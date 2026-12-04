import { traits, wantsKind, type Kind } from "./energy";
import type { Indexed } from "./programme-index";
import type { Needs } from "./store";
import { ENERGY_BUDGET, personalCost } from "./energy";
import type { Session } from "./types";

/** Topic match score, explainable: session-level topics weigh 3/2/1 by rank, plus 0.5 per matching paper. */
export function score(s: Session, interests: Set<string>, p: Indexed) {
  let sc = 0;
  s.tp.forEach((t, i) => interests.has(t) && (sc += 3 - i));
  for (const id of s.c) {
    const c = p.contentById.get(id);
    if (c?.tp.some((t) => interests.has(t))) sc += 0.5;
  }
  return sc;
}

export function matchedTopics(s: Session, interests: Set<string>) {
  return s.tp.filter((t) => interests.has(t));
}

export const overlaps = (a: Session, b: Session) => a.st < b.en && b.st < a.en;

export function fitsNeeds(s: Session, needs: Needs, p: Indexed) {
  const tr = traits(s, p);
  if (tr.kind === "break") return false;
  if (!wantsKind(needs.kinds, tr.kind)) return false;
  if (needs.avoidCrowds && tr.crowd === "busy" && tr.kind !== "keynote") return false;
  if (needs.avoidStanding && tr.standing) return false;
  return true;
}

/**
 * Greedy, energy-aware day planner. Picks the best-matching session per time window,
 * stops at the energy budget and leaves a rest gap after `breakEvery` back-to-back sessions.
 */
export function autoPlan(day: string, interests: string[], needs: Needs, p: Indexed, discover: string[] = []) {
  const set = new Set(interests), fresh = new Set(discover);
  const budget = ENERGY_BUDGET[needs.energy];
  const candidates = (p.sessionsByDay.get(day) ?? [])
    .filter((s) => !s.x?.cancelled && fitsNeeds(s, needs, p))
    .map((s) => ({ s, sc: score(s, set, p) + 0.5 * score(s, fresh, p) + (traits(s, p).kind === "keynote" ? 2 : 0) }))
    .filter((x) => x.sc > 0);
  const starts = [...new Set(candidates.map((x) => x.s.st))].sort((a, b) => a - b);
  const chosen: Session[] = [];
  let used = 0;
  let streak = 0;
  let restUntil = 0;
  for (const st of starts) {
    if (st < restUntil) continue;
    const options = candidates
      .filter((x) => x.s.st === st && !chosen.some((c) => overlaps(c, x.s)))
      .sort((a, b) => b.sc - a.sc);
    const best = options.find((o) => used + personalCost(o.s, p, needs).points <= budget);
    if (!best) continue;
    const prev = chosen[chosen.length - 1];
    streak = prev && best.s.st - prev.en <= 20 * 60000 ? streak + 1 : 1;
    chosen.push(best.s);
    used += personalCost(best.s, p, needs).points;
    if (streak >= needs.breakEvery) {
      restUntil = best.s.en + 30 * 60000; // protect at least 30 minutes of rest
      streak = 0;
    }
  }
  return { ids: chosen.map((s) => s.id), used, budget };
}

/** How often two topics appear on the same paper in this program (cosine), computed once per program. */
const affinityCache = new WeakMap<Indexed, (a: string, b: string) => number>();
function topicAffinity(p: Indexed) {
  let f = affinityCache.get(p);
  if (!f) {
    const one = new Map<string, number>(), two = new Map<string, number>();
    for (const c of p.contents)
      c.tp.forEach((a) => {
        one.set(a, (one.get(a) ?? 0) + 1);
        c.tp.forEach((b) => a !== b && two.set(`${a}|${b}`, (two.get(`${a}|${b}`) ?? 0) + 1));
      });
    f = (a, b) => (two.get(`${a}|${b}`) ?? 0) / Math.sqrt((one.get(a) ?? 1) * (one.get(b) ?? 1));
    affinityCache.set(p, f);
  }
  return f;
}

/**
 * Surprise relevance: a session outside your topics is a good surprise when its topics (and its papers' topics)
 * often go together with yours in this program, e.g. Health for someone into Accessibility.
 */
function surpriseRelevance(s: Session, mine: Set<string>, p: Indexed) {
  const aff = topicAffinity(p);
  const topics = new Set([...s.tp, ...s.c.flatMap((id) => p.contentById.get(id)?.tp ?? [])].filter((t) => !mine.has(t)));
  let r = 0;
  for (const t of topics) r += Math.max(0, ...[...mine].map((m) => aff(m, t)));
  return r / Math.sqrt(topics.size || 1);
}

/** Daily pick from outside the user's bubble: the most relevant surprises first, a different few each day. */
export function serendipity(interests: string[], p: Indexed, seed: string, n = 3, kinds?: Kind[], discover: string[] = []) {
  const set = new Set(interests), want = new Set(discover);
  // Surprises are talks, workshops or meet-ups by default; if the attendee chose types, use theirs
  const allowed: Kind[] = kinds?.length ? kinds : ["talks", "workshop", "social"];
  const all = p.sessions.filter((s) => {
    const k = traits(s, p).kind;
    // With topics to discover, surprises come from those; otherwise from anything outside the attendee's interests
    return !s.x?.cancelled && s.tp.length > 0 && s.c.length > 0 && (want.size ? s.tp.some((t) => want.has(t)) : !s.tp.some((t) => set.has(t))) && allowed.includes(k);
  });
  // Shortlist the surprises most related to the attendee's topics (unexpected AND likely relevant), then pick daily
  const pool = set.size ? all.map((s) => ({ s, r: surpriseRelevance(s, set, p) })).sort((a, b) => b.r - a.r).slice(0, Math.max(15, n * 5)).map((x) => x.s) : all;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out: Session[] = [];
  const used = new Set<number>();
  for (let i = 0; out.length < n && i < pool.length * 2; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const s = pool[h % pool.length];
    if (s && !used.has(s.id)) {
      used.add(s.id);
      out.push(s);
    }
  }
  return out;
}

/**
 * Sessions that share one of your topics AND introduce one you have not picked. Ranked by how related the NEW topic is
 * to your interests (a step somewhere new, not your usual), sessions led by a new topic first, and at most
 * 3 per new topic so the steps go in different directions.
 */
export function steppingStones(interests: string[], p: Indexed, n = 12, kinds?: Kind[]) {
  const set = new Set(interests);
  const ranked = p.sessions
    .filter((s) => !s.x?.cancelled && s.tp.some((t) => set.has(t)) && s.tp.some((t) => !set.has(t)) && traits(s, p).kind !== "break" && wantsKind(kinds, traits(s, p).kind))
    .map((s) => ({ s, led: !set.has(s.tp[0]), r: surpriseRelevance(s, set, p), lead: s.tp.find((t) => !set.has(t))! }))
    .sort((a, b) => Number(b.led) - Number(a.led) || b.r - a.r);
  const per = new Map<string, number>();
  const out: Session[] = [];
  for (const x of ranked) {
    if (out.length >= n) break;
    if ((per.get(x.lead) ?? 0) >= 3) continue;
    per.set(x.lead, (per.get(x.lead) ?? 0) + 1);
    out.push(x.s);
  }
  return out;
}

export function topicCounts(p: Indexed) {
  const c: Record<string, number> = {};
  p.sessions.forEach((s) => s.tp.forEach((t) => (c[t] = (c[t] ?? 0) + 1)));
  return c;
}
