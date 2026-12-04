/**
 * Server side of the Connect features. Everything is in small JSON files under .data/ (see json-store.ts).
 * A device is known only by sha256 of its random key; names are what people chose to show.
 */
import type { NextRequest } from "next/server";
import { jsonStore, clean } from "./json-store";
import { outingStore } from "./server-stores";
import { purgeMedia } from "./chat-media";
import { sha256 } from "./admin-auth";
import { featureEnabled } from "./settings-store";
import { programme } from "./agent/tools";
import { personalCost, traits, type EnergyLevel } from "./energy";
import { ACTIVITY_LABEL, BUDGET, POINTS, type ActivityType, type ChatMediaInfo, type DayScore, type MeetKind } from "./social";
import type { FeatureId } from "./shared-settings";

/* ---------------- identity ---------------- */
/** The hashed City-outings key (outings use their own device key), for outing group chats. */
export const outingHash = (request: NextRequest) => {
  const key = clean(request.headers.get("x-outing-key"), 100);
  return key.length >= 20 ? sha256(`outing:${key}`) : null;
};
export const deviceHash = (request: NextRequest) => {
  const key = clean(request.headers.get("x-device-key"), 100);
  return key.length >= 20 ? sha256(`device:${key}`) : null;
};
export const featureOn = (f: FeatureId) => featureEnabled(f);

/* ---------------- stores ---------------- */
export type Activity = { type: ActivityType; ref: string; day: string; points: number; at: number };
export type Player = { keyHash: string; name: string; joined: boolean; energy: EnergyLevel; activity: Activity[] };
export const players = jsonStore<Player>("players.json");

export type QaStored = { id: string; sessionId: number; text: string; name: string; keyHash: string; votes: string[]; answered: boolean; hidden?: boolean; at: number };
export const questions = jsonStore<QaStored>("questions.json");

export type MeetupStored = { id: string; title: string; topic: string; day: string; time: string; place: string; note: string; max: number; members: { name: string; keyHash: string }[]; at: number };
export const meetups = jsonStore<MeetupStored>("meetups.json");

export type IcebreakerStored = { id: string; promptId: string; text: string; name: string; keyHash: string; waves: string[]; at: number };
export const icebreakers = jsonStore<IcebreakerStored>("icebreakers.json");

export type MeetProfileStored = { id: string; keyHash: string; name: string; line: string; topics: string[]; open: MeetKind[]; contact: string; at: number };
export const meetProfiles = jsonStore<MeetProfileStored>("meet-profiles.json");
export type MeetRequestStored = { id: string; fromHash: string; fromName: string; fromLine: string; fromTopics?: string[]; toHash: string; kind: MeetKind; message: string; when: string; fromContact: string; toContact?: string; status: "pending" | "accepted" | "declined"; at: number };
export const meetRequests = jsonStore<MeetRequestStored>("meet-requests.json");

/* ---------------- days ---------------- */
let tzP: Promise<string> | null = null;
const tz = () => (tzP ??= programme().then((p) => p.meta.tz));
/** Today's date (YYYY-MM-DD) in the conference's time zone. */
export async function confDay(ms = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: await tz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
/** Outside the conference dates (before it, or a past edition used as preview data), check-in is open any time so people can try the leaderboard. */
export async function isPreview(now = Date.now()) {
  const p = await programme();
  return !!p.meta.start && !!p.meta.end && (now < p.meta.start || now > p.meta.end + 86400000);
}

/* ---------------- points ---------------- */
/**
 * Records one thing a person did (once per type + ref) and the points it earns.
 * `name` (already checked with mayUseName) fills in a player who has no name yet, so the board doesn't show "Attendee XXXX".
 */
export async function award(keyHash: string, type: ActivityType, ref: string, points: number, day?: string, name?: string) {
  const d = day ?? (await confDay());
  return players.update((list) => {
    let pl = list.find((x) => x.keyHash === keyHash);
    if (!pl) {
      pl = { keyHash, name: "", joined: false, energy: "medium", activity: [] };
      list.push(pl);
    }
    if (!pl.name && name) pl.name = name;
    if (pl.activity.some((a) => a.type === type && a.ref === ref)) return false;
    pl.activity.push({ type, ref, day: d, points, at: Date.now() });
    if (pl.activity.length > 2000) pl.activity.splice(0, pl.activity.length - 2000);
    return true;
  });
}
export const unaward = (keyHash: string, type: ActivityType, ref: string) =>
  players.update((list) => {
    const pl = list.find((x) => x.keyHash === keyHash);
    if (pl) pl.activity = pl.activity.filter((a) => !(a.type === type && a.ref === ref));
  });

/**
 * A player's score (see POINTS), split by conference day: 5 per session checked in, +5 pace bonus if that day's sessions
 * stayed within the daily energy, plus the fixed points for questions, meetups and meetings. Sessions count on the day
 * they take place; anything done outside the conference days counts only in the total ("other").
 */
export function scoreOf(pl: Player, days: string[]) {
  const budget = BUDGET[pl.energy] ?? BUDGET.medium;
  const byType: Partial<Record<ActivityType, number>> = {};
  const acc = new Map(days.map((day) => [day, { sessions: 0, energy: 0, connect: 0 }]));
  let other = 0;
  for (const a of pl.activity) {
    if (!(a.type in ACTIVITY_LABEL)) continue; // activity of a retired feature
    byType[a.type] = (byType[a.type] ?? 0) + 1;
    const d = acc.get(a.day);
    if (a.type === "checkin") {
      if (d) {
        d.sessions++;
        d.energy += a.points;
      } else other += POINTS.session;
    } else if (d) d.connect += a.points;
    else other += a.points;
  }
  const list: DayScore[] = days.map((day) => {
    const d = acc.get(day)!;
    const bonus = d.sessions > 0 && d.energy <= budget ? POINTS.paceBonus : 0;
    return { day, ...d, bonus, total: d.sessions * POINTS.session + bonus + d.connect };
  });
  return { total: list.reduce((n, d) => n + d.total, 0) + other, days: list, other, budget, byType, paced: list.filter((d) => d.bonus > 0).length };
}

/** The energy a session uses (same model as the plan). */
export async function sessionPoints(sessionId: number) {
  const p = await programme();
  const s = p.sessionById.get(sessionId);
  if (!s || traits(s, p).kind === "break") return null;
  return { s, points: personalCost(s, p).points, day: p.dayOf(s.st) };
}

export { POINTS };

/* ---------------- chats ---------------- */
export type ChatStored = { id: string; threadId: string; keyHash: string; name: string; text: string; media?: ChatMediaInfo; at: number; hidden?: boolean };
export const chatMessages = jsonStore<ChatStored>("chat-messages.json");
export type ChatBlock = { threadId: string; by: string; at: number };
export const chatBlocks = jsonStore<ChatBlock>("chat-blocks.json");

/**
 * Messages are kept until 7 days after the conference ends. When the programme is a past edition used as preview
 * data, each message is kept for 7 days instead.
 */
export async function chatCutoff(now = Date.now()) {
  const p = await programme();
  const end = p.meta.end ?? 0;
  const week = 7 * 86400000;
  return now > end + week ? now - week : 0;
}
/**
 * The profile of someone who writes in chats, shown only to people in the same chat (they tap the avatar).
 * Saved with each message they send and kept only as long as messages are.
 */
export type ChatProfile = { keyHash: string; name: string; person?: number | null; gender: string; line: string; topics: string[]; connect: string[]; at: number };
export const chatProfiles = jsonStore<ChatProfile>("chat-profiles.json");

export async function purgeOldChats() {
  const cut = await chatCutoff();
  await purgeMedia(cut);
  if (!cut) return;
  if ((await chatProfiles.read()).some((x) => x.at < cut)) await chatProfiles.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.at >= cut)));
  await chatMessages.update((list) => {
    const keep = list.filter((m) => m.at >= cut);
    if (keep.length !== list.length) list.splice(0, list.length, ...keep);
  });
}

/** Who may read and post in a thread, and how to show it. null = no access. */
export async function chatAccess(threadId: string, me: string, outingHash?: string | null) {
  const [kind, ref] = [threadId.split(":")[0], threadId.slice(threadId.indexOf(":") + 1)];
  if (kind === "dm") {
    const r = (await meetRequests.read()).find((x) => x.id === ref && x.status === "accepted");
    if (!r || (r.fromHash !== me && r.toHash !== me)) return null;
    const otherHash = r.fromHash === me ? r.toHash : r.fromHash;
    const otherName = r.fromHash === me ? ((await meetProfiles.read()).find((p) => p.keyHash === r.toHash)?.name ?? (await chatProfiles.read()).find((p) => p.keyHash === r.toHash)?.name ?? "Your contact") : r.fromName;
    const blocked = (await chatBlocks.read()).some((b) => b.threadId === threadId);
    return { kind: "dm" as const, title: otherName, subtitle: "Private chat · from your accepted meeting request", members: [me, otherHash], blocked };
  }
  if (kind === "mu") {
    const m = (await meetups.read()).find((x) => x.id === ref);
    if (!m || !m.members.some((x) => x.keyHash === me)) return null;
    return { kind: "meetup" as const, title: m.title, subtitle: `Meetup chat · ${m.members.length} people`, members: m.members.map((x) => x.keyHash), blocked: false };
  }
  if (kind === "ou") {
    // City outings identify people with their own device key (hashed as outing:<key>)
    const o = (await outingStore.read()).find((x) => x.id === ref);
    if (!o || !outingHash || !o.members.some((x) => x.keyHash === outingHash)) return null;
    return { kind: "outing" as const, title: o.place, subtitle: `Outing group chat · ${o.members.length} going · meet at ${o.meet}`, members: null, blocked: false };
  }
  if (kind === "s") {
    const p = await programme();
    const s = p.sessionById.get(Number(ref));
    if (!s) return null;
    return { kind: "session" as const, title: s.n, subtitle: "Session chat · open to everyone at this session", members: null, blocked: false };
  }
  return null;
}
