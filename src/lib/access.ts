/**
 * Access needs an attendee may declare (Profile → Access needs). They stay on the device unless the attendee chooses to
 * share them; organizers then see anonymous totals only, and any count from 1 to 4 as "fewer than 5".
 */
export const ACCESS_NEEDS = [
  { id: "captions", label: "Live captions", hint: "Text of what is said, on screen" },
  { id: "deaf", label: "Sign language interpreting", hint: "An interpreter in the sessions you plan" },
  { id: "mobility", label: "Step-free access or wheelchair seating", hint: "Routes without steps and a reserved place" },
  { id: "lowvision", label: "Low-vision support", hint: "Large print, described slides, help finding rooms" },
  { id: "neuro", label: "Neurodivergent-friendly information", hint: "Clear, predictable schedules and signs" },
] as const;
export type AccessNeedId = (typeof ACCESS_NEEDS)[number]["id"];
export const isNeed = (x: unknown): x is AccessNeedId => ACCESS_NEEDS.some((n) => n.id === x);

/** What the attendee chose, on this device. sent: a copy may be on the server (so it must be removed when sharing stops). */
export type Access = { needs: AccessNeedId[]; share: boolean; sent: boolean };

/** Organizers: a count, or "few" for 1 to 4 people. */
export type Count = number | "few";
export const FEW = 5;
export const toCount = (n: number): Count => (n > 0 && n < FEW ? "few" : n);
export const countText = (c: Count) => (c === "few" ? "fewer than 5" : c.toLocaleString("en-US"));
/** people: how many share; needs: per need; sessions: per need, the sessions they plan (most people first). */
export type AccessTotals = { people: Count; needs: Record<AccessNeedId, Count>; sessions: Record<AccessNeedId, { id: number; n: Count }[]> };
