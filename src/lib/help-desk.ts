import { randomInt, randomUUID } from "node:crypto";
import { jsonStore } from "./json-store";
import { findAllOrganisers, type Organiser } from "./organiser-store";
import type { NextRequest } from "next/server";
import { ADMIN_COOKIE, isChair, readSession } from "./admin-auth";
import { deviceHash } from "./social-server";
import { takeMedia } from "./chat-media";
import { VOICE_MAX_SECS, cleanTranscript, type ChatMediaInfo } from "./social";

/**
 * Help chats: an attendee the room agent couldn't help talks to one member of the organising team.
 * Stored in MongoDB "help-chats". The attendee is known only by their hashed device key and the name they give.
 */
export type HelpStatus = "available" | "busy" | "away";
export type HelpMsg = { from: "attendee" | "organiser"; text: string; at: number; media?: ChatMediaInfo };
export type HelpChat = {
  id: string;
  attendee: string; // hashed device key
  attendeeName: string;
  orgId: string;
  orgName: string;
  open: boolean;
  at: number;
  msgs: HelpMsg[];
  seenByAttendee: number; // time of the last message each side has seen (for unread counts)
  seenByOrg: number;
};
export const helpChats = jsonStore<HelpChat>("help-chats.json");
export const statusOf = (o: Organiser): HelpStatus => o.status ?? "available";
const RANK: Record<HelpStatus, number> = { available: 0, busy: 1, away: 2 };

/** The organising team (confirmed accounts, the chair included: they help attendees too), available first and away last. */
export async function team() {
  const list = (await findAllOrganisers()).filter((o) => o.verified);
  return list
    .map((o) => ({ id: o.id, name: o.name, status: statusOf(o), email: o.email }))
    .sort((a, b) => RANK[a.status] - RANK[b.status] || a.name.localeCompare(b.name));
}

/** A random team member (the chair included): among the available ones first, then the busy ones. Away members are never picked. */
export async function pickOrganiser() {
  const pool = (await team()).filter((o) => o.status !== "away");
  const avail = pool.filter((o) => o.status === "available");
  const from = avail.length ? avail : pool;
  return from.length ? from[randomInt(0, from.length)] : null;
}

export function newChat(attendee: string, attendeeName: string, org: { id: string; name: string }, question: string): HelpChat {
  const at = Date.now();
  return { id: randomUUID(), attendee, attendeeName, orgId: org.id, orgName: org.name, open: true, at, msgs: question ? [{ from: "attendee", text: question, at }] : [], seenByAttendee: at, seenByOrg: 0 };
}

/**
 * Who may use help chat "help:<id>" for photos and voice messages: the attendee (device key) or an organizer
 * (sign-in): the assigned one (team member or chair) may send; the chair may read every chat. `who` is the uploader key stored with the file.
 */
export async function helpAccess(threadId: string, request: NextRequest) {
  if (!threadId.startsWith("help:")) return null;
  const c = (await helpChats.read()).find((x) => x.id === threadId.slice(5));
  if (!c) return null;
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (s && (c.orgId === s.sub || isChair(s.email))) return { c, who: `org:${s.sub}`, canSend: c.orgId === s.sub && c.open };
  const me = deviceHash(request);
  if (me && me === c.attendee) return { c, who: me, canSend: c.open };
  return null;
}

/** A photo or voice message sent with a help-chat message (uploaded first to /api/chat/media?t=help:<id>). */
export async function helpMedia(md: unknown, chatId: string, who: string): Promise<ChatMediaInfo | null | undefined> {
  if (!md || typeof md !== "object") return undefined;
  const m = md as Record<string, unknown>;
  const id = typeof m.id === "string" ? m.id.slice(0, 60) : "";
  const kind = id ? await takeMedia(id, `help:${chatId}`, who) : null;
  if (!kind) return null;
  const int = (v: unknown, max: number) => Math.min(max, Math.max(1, Math.round(Number(v) || 1)));
  const said = cleanTranscript(m.text);
  return kind === "image" ? { id, kind, w: int(m.w, 4000), h: int(m.h, 4000) } : { id, kind, secs: int(m.secs, VOICE_MAX_SECS), ...(said ? { text: said } : {}) };
}

export const unread = (c: HelpChat, side: "attendee" | "organiser") =>
  c.msgs.filter((m) => m.from !== side && m.at > (side === "attendee" ? c.seenByAttendee : c.seenByOrg)).length;
