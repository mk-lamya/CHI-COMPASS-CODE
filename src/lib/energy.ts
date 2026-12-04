import type { Indexed } from "./programme-index";
import type { Session } from "./types";

export type Kind = "talks" | "keynote" | "workshop" | "posters" | "social" | "break" | "other";
export type Crowd = "calm" | "moderate" | "busy";
export type Traits = { kind: Kind; energy: number; crowd: Crowd; standing: boolean; minutes: number; typeName: string };

/**
 * Energy, kept simple on purpose: every session type costs a fixed 1, 2 or 3, the same for everyone, and each day has a
 * fixed limit. Nothing else is added. Almost every CHI session lasts 90 minutes, so the type is what makes the difference.
 * The numbers are a design estimate (listening < concentrating or socializing < hands-on or standing), not a measurement.
 */
export const ENERGY_BUDGET = { low: 4, medium: 6, high: 8 } as const;
export type EnergyLevel = keyof typeof ENERGY_BUDGET;
export const ENERGY_COST: Record<Kind, number> = { keynote: 1, other: 1, talks: 2, social: 2, workshop: 3, posters: 3, break: 0 };
/** Why a type costs what it costs, in a few words. */
export const ENERGY_WHY: Record<Kind, string> = {
  keynote: "Sit back and listen to one speaker",
  other: "Short or light",
  talks: "Stay focused through several talks",
  social: "Talk with new people",
  workshop: "Work and discuss the whole time",
  posters: "Stand, walk and chat in a busy hall",
  break: "Recharge",
};
/** The types in the order they are explained: lightest first. */
export const ENERGY_ORDER: Kind[] = ["break", "keynote", "talks", "social", "workshop", "posters"];

export const KIND_LABEL: Record<Kind, string> = {
  talks: "Paper talks",
  keynote: "Keynote / plenary",
  workshop: "Workshop / course",
  posters: "Posters & demos",
  social: "Meet-up / panel",
  break: "Break",
  other: "Other",
};

export const CROWD_LABEL: Record<Crowd, string> = { calm: "Usually calm", moderate: "Moderately busy", busy: "Busy & loud" };
export const CROWD_SHORT: Record<Crowd, string> = { calm: "Calm room", moderate: "Some people", busy: "Busy room" };

const cache = new WeakMap<Session, Traits>();

/** Heuristic, explainable energy/sensory model. Shown to users as estimates, never as facts. */
export function traits(s: Session, p: Indexed): Traits {
  const hit = cache.get(s);
  if (hit) return hit;
  const typeName = p.typeById.get(s.ty)?.name ?? "Session";
  const t = typeName.toLowerCase();
  const name = s.n.toLowerCase();
  const mins = Math.max(15, Math.round((s.en - s.st) / 60000));
  const cap = s.r != null ? p.roomById.get(s.r)?.cap ?? null : null;
  let kind: Kind = "other";
  if (s.k !== "SESSION" || t.includes("break") || /\b(lunch|coffee break)\b/.test(name)) kind = "break";
  else if (t.includes("keynote") || t.includes("plenary") || t.includes("award")) kind = "keynote";
  else if (t.includes("workshop") || t.includes("course")) kind = "workshop";
  else if (t.includes("poster") || t.includes("demo") || t.includes("student research")) kind = "posters";
  else if (t.includes("meet") || t.includes("panel") || t.includes("mentor") || t.includes("plaza")) kind = "social";
  else if (t.includes("paper") || t.includes("journal")) kind = "talks";

  const energy = ENERGY_COST[kind];
  let crowd: Crowd = "moderate";
  if (kind === "keynote" || kind === "posters") crowd = "busy";
  else if (kind === "workshop") crowd = "calm";
  else if (cap != null) crowd = cap >= 400 ? "busy" : cap >= 150 ? "moderate" : "calm";
  const out: Traits = { kind, energy, crowd, standing: kind === "posters", minutes: mins, typeName };
  cache.set(s, out);
  return out;
}

/** What decides an attendee's daily limit (a subset of Needs in the store). */
export type EnergyPrefs = { energy: EnergyLevel };

/** The energy a session costs: fixed by its type, the same for everyone. (prefs kept so callers read the same.) */
export function personalCost(s: Session, p: Indexed, prefs?: EnergyPrefs): { points: number } {
  void prefs;
  return { points: traits(s, p).energy };
}

export const dailyBudget = (prefs: EnergyPrefs) => ENERGY_BUDGET[prefs.energy];

/** Energy already planned on a day (from the attendee's saved sessions), with their personal costs. */
export function plannedOnDay(day: string, saved: number[], p: Indexed, prefs: EnergyPrefs, except?: number) {
  return saved.reduce((sum, id) => {
    if (id === except) return sum;
    const s = p.sessionById.get(id);
    return s && p.dayOf(s.st) === day ? sum + personalCost(s, p, prefs).points : sum;
  }, 0);
}

/** Session types an attendee can choose to attend (breaks are always allowed). */
export const CHOOSABLE_KINDS: Kind[] = ["talks", "keynote", "workshop", "posters", "social", "other"];
/** Does the attendee want this type? No choice (or an empty one) means all types. */
export const wantsKind = (kinds: Kind[] | undefined, kind: Kind) => !kinds?.length || kind === "break" || kinds.includes(kind);
