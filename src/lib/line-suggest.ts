import type { Indexed } from "./programme-index";
import { normName as norm } from "./people-search";

/**
 * Completions for "Ask me about…": the attendee's own papers, the app's topics, and phrases that several CHI paper titles
 * share ("augmented reality", "older adults"). Worked out on the device; nothing typed is sent anywhere.
 */
export type LineHit = { /** the whole line if this is chosen */ line: string; text: string; from: "paper" | "topic" | "phrase" };
type Phrase = { text: string; key: string; n: number; from: "topic" | "phrase" };
export const LINE_MAX = 120;

const STOP = new Set(
  "a an and are as at be between beyond but by can do does for from how i in into is it its of on or our than that the their them this through to toward towards under using via vs was we what when where which who why with within without your you not new case study exploring understanding investigating examining designing design supporting towards toward paper work based among across during about after before if s 1 2 3".split(" ")
);
const cache = new WeakMap<Indexed, Phrase[]>();
function phrases(p: Indexed): Phrase[] {
  const hit = cache.get(p);
  if (hit) return hit;
  const seen = new Map<string, { text: string; n: number }>();
  for (const c of p.contents) {
    const mine = new Set<string>();
    for (const part of c.t.split(/[:?!.,;()"“”–—]/)) {
      const words = part.split(/\s+/).filter(Boolean);
      for (let i = 0; i < words.length; i++)
        for (let len = 2; len <= 4 && i + len <= words.length; len++) {
          const w = words.slice(i, i + len);
          if (STOP.has(norm(w[0])) || STOP.has(norm(w[len - 1])) || w.some((x) => !/^[\p{L}\p{N}’'-]+$/u.test(x) || /^\d+$/.test(x))) continue;
          // Lower case, except acronyms and names like AI, LLMs or GenAI
          const text = w.map((x) => (/[A-Z].*[A-Z]/.test(x.slice(0, 6)) && !x.includes("-") ? x : x.toLowerCase())).join(" ");
          const key = norm(text);
          if (mine.has(key)) continue;
          mine.add(key);
          const e = seen.get(key);
          if (e) e.n++;
          else seen.set(key, { text, n: 1 });
        }
    }
  }
  let list = [...seen].filter(([, e]) => e.n >= 3);
  // "mixed reality" is enough: drop a shorter phrase that nearly always appears inside a longer one
  const inLonger = new Map<string, number>();
  for (const [k, e] of list) {
    const w = k.split(" ");
    for (const s of [w.slice(1).join(" "), w.slice(0, -1).join(" ")]) inLonger.set(s, Math.max(inLonger.get(s) ?? 0, e.n));
  }
  list = list.filter(([k, e]) => (inLonger.get(k) ?? 0) < e.n * 0.8);
  const out: Phrase[] = [...p.topics.map((t) => ({ text: t.label, key: norm(t.label), n: 1000, from: "topic" as const })), ...list.map(([key, e]) => ({ text: e.text, key, n: e.n, from: "phrase" as const }))];
  cache.set(p, out);
  return out;
}

/** A paper title that fits the field: its part before the colon if the whole doesn't fit. */
const short = (t: string) => (t.length <= 80 ? t : t.split(":")[0].trim());

/** Suggestions for the line as typed so far; they complete its last words. Empty line: the attendee's own papers. */
export function suggestLine(p: Indexed, line: string, papers: number[], n = 7): LineHit[] {
  const titles = papers.map((id) => p.contentById.get(id)?.t).filter((t): t is string => !!t).map(short).filter((t) => t.length <= LINE_MAX);
  if (!line.trim()) return [...new Set(titles)].slice(0, n).map((t) => ({ line: t, text: t, from: "paper" }));
  const cut = Math.max(line.lastIndexOf(","), line.lastIndexOf(";")) + 1;
  const head = line.slice(0, cut), last = line.slice(cut);
  const lead = last.match(/^\s*/)![0];
  const words = last.trim().split(/\s+/).filter(Boolean);
  const ends = /\s$/.test(last);
  const out: LineHit[] = [];
  const used = new Set<string>();
  const add = (text: string, keep: string, from: LineHit["from"]) => {
    const next = head + (head && !lead ? " " : lead) + (keep ? keep + " " : "") + text;
    if (next.length > LINE_MAX || used.has(norm(text)) || norm(next) === norm(line)) return;
    used.add(norm(text));
    out.push({ line: next, text, from });
  };
  const whole = norm(last);
  if (whole.length >= 2) for (const t of titles) if (norm(t).includes(whole)) add(t, "", "paper");
  // Complete the last 4, 3, 2 or 1 words, the longest match first
  for (let k = Math.min(4, words.length); k >= 1 && out.length < n; k--) {
    const tail = norm(words.slice(-k).join(" ")) + (ends ? " " : "");
    if (tail.trim().length < 2 || (k === 1 && STOP.has(tail.trim()))) continue;
    const keep = words.slice(0, -k).join(" ");
    phrases(p)
      .map((x) => ({ x, r: x.key.startsWith(tail) ? 2 : x.from === "topic" && (" " + x.key).includes(" " + tail.trimEnd()) ? 1 : 0 }))
      .filter((h) => h.r > 0)
      .sort((a, b) => b.r - a.r || b.x.n - a.x.n || a.x.key.length - b.x.key.length)
      .slice(0, n)
      .forEach((h) => add(h.x.text, keep, h.x.from));
  }
  return out.slice(0, n);
}
