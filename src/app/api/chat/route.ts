import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { NAME_ERROR, identityOf, mayUseName } from "@/lib/identity";
import { isChiName } from "@/lib/people-server";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { chatAccess, chatBlocks, chatCutoff, chatMessages, chatProfiles, deviceHash, featureOn, meetRequests, meetups, outingHash, purgeOldChats } from "@/lib/social-server";
import { outingStore } from "@/lib/server-stores";
import { programme } from "@/lib/agent/tools";
import { MEDIA_LABEL, VOICE_MAX_SECS, cleanTranscript, type ChatMediaInfo, type ChatThread, type ChatView } from "@/lib/social";
import { dropMedia, takeMedia } from "@/lib/chat-media";
import { pushToPeople } from "@/lib/push";
import { helpChats } from "@/lib/help-desk";

/**
 * Attendee chats (see lib/social.ts for the three kinds). Messages are deleted 7 days after the conference.
 * GET            → my chats (private chats, my meetups, session chats I joined or posted in; ?sessions=1,2 adds visited ones)
 * GET ?t=<id>    → one chat's messages (poll for new ones)
 * POST { t, text, name, media? }               → send (media: a photo or voice message from /api/chat/media)
 * PATCH { id, action: "delete" }               → delete my message
 * PATCH { t, action: "block" | "unblock" }     → close a private chat for both people (only the blocker can reopen it)
 */
const off = () => NextResponse.json({ error: "Chats are not open." }, { status: 404 });
/** One line for lists and notifications: "Photo", "Voice message: hello". */
const short = (text: string, media?: ChatMediaInfo) => (media ? `${MEDIA_LABEL[media.kind]}${text ? `: ${text}` : ""}` : text);
const noAccess = () => NextResponse.json({ error: "You can’t open this chat." }, { status: 403 });

async function threadInfo(threadId: string, me: string, ou?: string | null): Promise<ChatThread | null> {
  const a = await chatAccess(threadId, me, ou);
  if (!a) return null;
  const cut = await chatCutoff();
  const last = (await chatMessages.read()).filter((m) => m.threadId === threadId && !m.hidden && m.at >= cut).at(-1);
  return { id: threadId, kind: a.kind, title: a.title, subtitle: a.subtitle, last: last ? { name: last.name, text: short(last.text, last.media), at: last.at } : null, blocked: a.blocked };
}

async function view(threadId: string, me: string, ou?: string | null): Promise<ChatView | null> {
  const thread = await threadInfo(threadId, me, ou);
  if (!thread) return null;
  const cut = await chatCutoff();
  // People who aren't in the program are marked, so a lookalike name can't pass for an author
  const rows = (await chatMessages.read()).filter((m) => m.threadId === threadId && !m.hidden && m.at >= cut).slice(-200);
  const guests = new Set<string>();
  for (const n of new Set(rows.map((m) => m.name))) if (!(await isChiName(n))) guests.add(n);
  const messages = rows.map((m) => ({ id: m.id, name: m.name, text: m.text, ...(m.media ? { media: m.media } : {}), at: m.at, mine: m.keyHash === me, guest: guests.has(m.name) }));
  return { thread, messages, canPost: !thread.blocked };
}

export async function GET(request: NextRequest) {
  if (!(await featureOn("chat"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  await purgeOldChats();
  const t = clean(request.nextUrl.searchParams.get("t"), 80);
  if (t) {
    const v = await view(t, me, outingHash(request));
    return v ? NextResponse.json(v, { headers: { "Cache-Control": "no-store" } }) : noAccess();
  }
  const ids = new Set<string>();
  (await meetRequests.read()).filter((r) => r.status === "accepted" && (r.fromHash === me || r.toHash === me)).forEach((r) => ids.add(`dm:${r.id}`));
  (await meetups.read()).filter((m) => m.members.some((x) => x.keyHash === me)).forEach((m) => ids.add(`mu:${m.id}`));
  const ou = outingHash(request);
  if (ou) (await outingStore.read()).filter((o) => o.members.some((x) => x.keyHash === ou)).forEach((o) => ids.add(`ou:${o.id}`));
  (await chatMessages.read()).filter((m) => m.keyHash === me && m.threadId.startsWith("s:")).forEach((m) => ids.add(m.threadId));
  const p = await programme();
  (request.nextUrl.searchParams.get("sessions") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => p.sessionById.has(n))
    .slice(0, 30)
    .forEach((n) => ids.add(`s:${n}`));
  const list = (await Promise.all([...ids].map((id) => threadInfo(id, me, ou)))).filter((x): x is ChatThread => !!x);
  // Chats with the organizing committee (started from the assistant); they open with /api/help
  for (const c of (await helpChats.read()).filter((x) => x.attendee === me).slice(-10)) {
    const m = c.msgs.at(-1);
    list.push({ id: `help:${c.id}`, kind: "organizer", title: "Organizing committee", subtitle: `${c.orgName}${c.open ? "" : " · ended"}`, last: m ? { name: m.from === "attendee" ? c.attendeeName : c.orgName, text: short(m.text, m.media), at: m.at } : null, blocked: false });
  }
  list.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
  return NextResponse.json(list, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!(await featureOn("chat"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`chat:${me}`, 20, 60 * 1000) || rateLimited(`chat-ip:${clientIp(request.headers)}`, 120, 60 * 1000))
    return NextResponse.json({ error: "You’re sending messages very fast. Wait a moment." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const t = clean(b.t, 80), text = clean(b.text, 1000), name = clean(b.name, 60);
  if (!(await mayUseName(me, name))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  const md = (b.media && typeof b.media === "object" ? b.media : null) as Record<string, unknown> | null;
  if (!text && !md) return NextResponse.json({ error: "Write a message." }, { status: 400 });
  const a = await chatAccess(t, me, outingHash(request));
  if (!a) return noAccess();
  if (a.blocked) return NextResponse.json({ error: "This chat is closed." }, { status: 403 });
  let media: ChatMediaInfo | undefined;
  if (md) {
    const id = clean(md.id, 60);
    const kind = id ? await takeMedia(id, t, me) : null;
    if (!kind) return NextResponse.json({ error: "This file could not be sent. Try again." }, { status: 400 });
    const int = (v: unknown, max: number) => Math.min(max, Math.max(1, Math.round(Number(v) || 1)));
    const said = cleanTranscript(md.text);
    media = kind === "image" ? { id, kind, w: int(md.w, 4000), h: int(md.h, 4000) } : { id, kind, secs: int(md.secs, VOICE_MAX_SECS), ...(said ? { text: said } : {}) };
  }
  const old = await chatMessages.update((list) => {
    list.push({ id: randomUUID(), threadId: t, keyHash: me, name, text, ...(media ? { media } : {}), at: Date.now() });
    return list.length > 20000 ? list.splice(0, list.length - 20000) : [];
  });
  await dropMedia(old.map((m) => m.media?.id));
  // The people in this chat can open the writer's profile by tapping their avatar
  const pr = (b.profile && typeof b.profile === "object" ? b.profile : {}) as Record<string, unknown>;
  const strs = (v: unknown, n: number) => (Array.isArray(v) ? v.map((x) => clean(x, 40)).filter(Boolean).slice(0, n) : []);
  const person = (await identityOf(me))?.name === name ? ((await identityOf(me))?.person ?? null) : null;
  await chatProfiles.update((list) => {
    const next = { keyHash: me, name, person, gender: clean(pr.gender, 20), line: clean(pr.line, 120), topics: strs(pr.topics, 8), connect: strs(pr.connect, 8), at: Date.now() };
    const i = list.findIndex((x) => x.keyHash === me);
    if (i >= 0) list[i] = next;
    else list.push(next);
  });
  void notifyChat(t, a, me, outingHash(request), name, short(text, media));
  return NextResponse.json(await view(t, me, outingHash(request)), { status: 201 });
}

export async function PATCH(request: NextRequest) {
  if (!(await featureOn("chat"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.action === "delete") {
    const id = clean(b.id, 60);
    let thread = "", file: string | undefined;
    const err = await chatMessages.update((list) => {
      const i = list.findIndex((m) => m.id === id);
      if (i < 0) return "This message no longer exists.";
      if (list[i].keyHash !== me) return "You can only delete your own messages.";
      thread = list[i].threadId;
      file = list[i].media?.id;
      list.splice(i, 1);
      return null;
    });
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    await dropMedia([file]);
    return NextResponse.json(await view(thread, me, outingHash(request)));
  }
  if (b.action === "block" || b.action === "unblock") {
    const t = clean(b.t, 80);
    const a = await chatAccess(t, me);
    if (!a || a.kind !== "dm") return noAccess();
    const err = await chatBlocks.update((list) => {
      const i = list.findIndex((x) => x.threadId === t);
      if (b.action === "block") {
        if (i < 0) list.push({ threadId: t, by: me, at: Date.now() });
      } else if (i >= 0) {
        if (list[i].by !== me) return "Only the person who closed this chat can reopen it.";
        list.splice(i, 1);
      }
      return null;
    });
    if (err) return NextResponse.json({ error: err }, { status: 403 });
    return NextResponse.json(await view(t, me));
  }
  return NextResponse.json({ error: "Invalid request." }, { status: 400 });
}

/**
 * A new message notifies the other people in that chat: both people in a private chat, the meetup's or outing's
 * members, and for a session chat the people who have written in it. One notification per chat (the newest replaces it).
 */
async function notifyChat(t: string, a: NonNullable<Awaited<ReturnType<typeof chatAccess>>>, me: string, myOuting: string | null, name: string, text: string) {
  const payload = { title: `${name} · ${a.title}`.slice(0, 80), body: text.slice(0, 160), tag: `chat:${t}`, url: `/chat?t=${encodeURIComponent(t)}` };
  if (a.kind === "outing") {
    const o = (await outingStore.read()).find((x) => x.id === t.slice(3));
    if (o) pushToPeople({ outings: o.members.map((m) => m.keyHash), devices: (await chatMessages.read()).filter((m) => m.threadId === t).map((m) => m.keyHash), except: [me, myOuting] }, payload);
  } else if (a.members) pushToPeople({ devices: a.members, except: [me] }, payload);
  else pushToPeople({ devices: (await chatMessages.read()).filter((m) => m.threadId === t).map((m) => m.keyHash), except: [me] }, payload);
}
