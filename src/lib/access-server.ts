import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { clean, jsonStore } from "./json-store";
import { chatCutoff } from "./social-server";
import { ACCESS_NEEDS, toCount, type AccessNeedId, type AccessTotals } from "./access";

/** Kept under a key of its own ("access:…"), so a record can't be matched with the same person's chats, points or name. */
type AccessRow = { who: string; needs: AccessNeedId[]; sessions: number[]; at: number };
export const accessStore = jsonStore<AccessRow>("access-needs.json");
export const accessKey = (request: NextRequest) => {
  const key = clean(request.headers.get("x-device-key"), 100);
  return key.length >= 20 ? createHash("sha256").update(`access:${key}`).digest("hex") : null;
};

/** Deleted a week after the conference (like chats). */
export async function purgeAccess() {
  const cut = await chatCutoff();
  if (cut && (await accessStore.read()).some((x) => x.at < cut)) await accessStore.update((l) => void l.splice(0, l.length, ...l.filter((x) => x.at >= cut)));
}

/** Anonymous totals for organizers: never a row, and never an exact number below 5. */
export async function accessTotals(): Promise<AccessTotals> {
  await purgeAccess();
  const rows = await accessStore.read();
  const needs = {} as AccessTotals["needs"], sessions = {} as AccessTotals["sessions"];
  for (const { id } of ACCESS_NEEDS) {
    const mine = rows.filter((r) => r.needs.includes(id));
    needs[id] = toCount(mine.length);
    const per = new Map<number, number>();
    for (const r of mine) for (const s of r.sessions) per.set(s, (per.get(s) ?? 0) + 1);
    // Sessions with few people come after the others, in session order, so their order says nothing
    sessions[id] = [...per]
      .map(([s, n]) => ({ id: s, n: toCount(n) }))
      .sort((a, b) => (b.n === "few" ? 0 : b.n) - (a.n === "few" ? 0 : a.n) || a.id - b.id);
  }
  return { people: toCount(rows.length), needs, sessions };
}
