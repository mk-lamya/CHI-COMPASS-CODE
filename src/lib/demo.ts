/**
 * Synthetic attendees for the organiser demo. NO real personal data: pseudonymous IDs,
 * generated from a fixed seed so every visitor sees the same numbers.
 */
import type { Indexed } from "./programme";
import { traits } from "./energy";
import type { Session } from "./types";

export const NEEDS = [
  { id: "captions", label: "Live captions", rate: 0.08 },
  { id: "quiet", label: "Quiet room access", rate: 0.1 },
  { id: "neuro", label: "Neurodivergent-friendly info", rate: 0.08 },
  { id: "mobility", label: "Step-free / wheelchair seating", rate: 0.04 },
  { id: "lowvision", label: "Low-vision support", rate: 0.04 },
  { id: "deaf", label: "Sign language interpreting", rate: 0.015 },
  { id: "rest", label: "Seated rest areas", rate: 0.06 },
] as const;
export type NeedId = (typeof NEEDS)[number]["id"];

const ROLES = ["Student", "Academic", "Industry", "Other"] as const;
const REGIONS = ["North America", "Europe", "East Asia", "South Asia", "Latin America", "Africa", "Oceania", "Middle East"];
const REGION_W = [0.38, 0.3, 0.16, 0.06, 0.04, 0.02, 0.02, 0.02];

export type Attendee = {
  id: string;
  role: (typeof ROLES)[number];
  region: string;
  firstTimer: boolean;
  energy: "low" | "medium" | "high";
  interests: string[];
  needs: NeedId[];
};

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, items: readonly T[], weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (let i = 0; i < items.length; i++) if ((x -= weights[i]) <= 0) return items[i];
  return items[items.length - 1];
}

export function generateAttendees(p: Indexed, n = 3200): Attendee[] {
  const r = rng(2027);
  const topicW: Record<string, number> = {};
  p.sessions.forEach((s) => s.tp.forEach((t) => (topicW[t] = (topicW[t] ?? 0) + 1)));
  const ids = p.topics.map((t) => t.id);
  const w = ids.map((id) => Math.sqrt(topicW[id] ?? 1));
  return Array.from({ length: n }, (_, i) => {
    const k = 3 + Math.floor(r() * 4);
    const interests = new Set<string>();
    while (interests.size < k) interests.add(pick(r, ids, w));
    const role = pick(r, ROLES, [0.42, 0.33, 0.2, 0.05]);
    return {
      id: `A-${String(i + 1).padStart(4, "0")}`,
      role,
      region: pick(r, REGIONS, REGION_W),
      firstTimer: r() < (role === "Student" ? 0.55 : 0.25),
      energy: pick(r, ["low", "medium", "high"] as const, [0.2, 0.55, 0.25]),
      interests: [...interests],
      needs: NEEDS.filter((nd) => r() < nd.rate).map((nd) => nd.id),
    };
  });
}

export type Forecast = { s: Session; expected: number; captions: number; access: number; cap: number | null; fill: number | null };

/**
 * Expected attendance per session on a day. Each attendee attends a time window with a probability that
 * depends on their energy, and chooses between parallel sessions with a softmax over topic match.
 */
export function forecastDay(day: string, people: Attendee[], p: Indexed): Forecast[] {
  const sessions = (p.sessionsByDay.get(day) ?? []).filter((s) => traits(s, p).kind !== "break");
  const windows = new Map<number, Session[]>();
  sessions.forEach((s) => {
    if (!windows.has(s.st)) windows.set(s.st, []);
    windows.get(s.st)!.push(s);
  });
  // Pre-compute per-session topic weights for fast scoring
  const weights = new Map<number, Map<string, number>>();
  for (const s of sessions) {
    const m = new Map<string, number>();
    s.tp.forEach((t, i) => m.set(t, (m.get(t) ?? 0) + (3 - i)));
    s.c.forEach((id) => p.contentById.get(id)?.tp.forEach((t) => m.set(t, (m.get(t) ?? 0) + 0.15)));
    weights.set(s.id, m);
  }
  const acc = new Map<number, { e: number; c: number; a: number }>(sessions.map((s) => [s.id, { e: 0, c: 0, a: 0 }]));
  const attendP = { low: 0.45, medium: 0.65, high: 0.8 };
  for (const person of people) {
    const needsCaptions = person.needs.includes("captions") || person.needs.includes("deaf");
    const hasNeed = person.needs.length > 0;
    for (const group of windows.values()) {
      const ex = group.map((s) => {
        const wm = weights.get(s.id)!;
        let sc = traits(s, p).kind === "keynote" ? 4 : 0;
        for (const t of person.interests) sc += wm.get(t) ?? 0;
        return Math.exp(0.7 * Math.min(sc, 8));
      });
      const total = ex.reduce((a, b) => a + b, 0);
      group.forEach((s, i) => {
        const v = (attendP[person.energy] * ex[i]) / total;
        const a = acc.get(s.id)!;
        a.e += v;
        if (needsCaptions) a.c += v;
        if (hasNeed) a.a += v;
      });
    }
  }
  return sessions.map((s) => {
    const a = acc.get(s.id)!;
    const cap = s.r != null ? p.roomById.get(s.r)?.cap ?? null : null;
    return { s, expected: Math.round(a.e), captions: Math.round(a.c), access: Math.round(a.a), cap, fill: cap ? a.e / cap : null };
  });
}

/** For an at-risk session, find a parallel session in a bigger room whose crowd would fit the smaller room. */
export function suggestSwap(f: Forecast, all: Forecast[]) {
  if (f.cap == null) return null;
  return (
    all
      .filter((o) => o.s.id !== f.s.id && o.s.st === f.s.st && o.cap != null && o.cap >= f.expected && o.expected <= f.cap! * 0.9)
      .sort((a, b) => a.cap! - b.cap!)[0] ?? null
  );
}
