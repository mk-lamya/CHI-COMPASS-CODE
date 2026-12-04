import { NextResponse, type NextRequest } from "next/server";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { deviceHash } from "@/lib/social-server";
import { findById } from "@/lib/organiser-store";
import { helpChats, helpMedia, newChat, pickOrganiser, statusOf, unread, type HelpChat } from "@/lib/help-desk";
import { helpMail, sendMail } from "@/lib/mailer";

/**
 * Talk to an organizer (when the room agent can't help). The attendee is identified by their device key.
 * GET [?id=]                           → my open chat, or one of my chats by id (also ended ones), with the organizer's availability
 * POST { action: "start", name, text } → connects to a random team member (available first, then busy) and notifies them
 * POST { action: "send", text, id? }   → a message in my open chat (or in chat `id`)
 * POST { action: "close", id? }        → ends my chat
 * These chats also appear in Connect → Chats as "Organizing committee" (thread id "help:<id>").
 */
async function mine(me: string, id?: string | null) {
  const c = (await helpChats.read()).filter((x) => x.attendee === me && (id ? x.id === id : x.open)).at(-1);
  if (!c) return { chat: null };
  const org = await findById(c.orgId);
  const { attendee: _a, ...rest } = c;
  void _a;
  return { chat: { ...rest, orgStatus: org ? statusOf(org) : "away", unread: unread(c, "attendee") } };
}

export async function GET(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ chat: null });
  // Opening the chat marks the organizer's messages as seen
  const id = request.nextUrl.searchParams.get("id");
  if (request.nextUrl.searchParams.get("seen")) await helpChats.update((l) => l.forEach((c) => c.attendee === me && (id ? c.id === id : c.open) && (c.seenByAttendee = Date.now())));
  return NextResponse.json(await mine(me, id), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Open the app again and retry." }, { status: 400 });
  if (rateLimited(`help:${me}:${clientIp(request.headers)}`, 30, 60_000)) return NextResponse.json({ error: "Too many messages. Wait a minute." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { action?: string; name?: unknown; text?: unknown; id?: string; media?: unknown };
  const id = typeof b.id === "string" ? b.id : null;
  const text = clean(b.text, 1000);

  if (b.action === "start") {
    const existing = (await mine(me)).chat;
    if (existing) return NextResponse.json({ chat: existing });
    const org = await pickOrganiser();
    if (!org) return NextResponse.json({ error: "No organizer is available right now. Try again later, or ask at the registration desk." }, { status: 503 });
    const name = clean(b.name, 60) || "An attendee";
    await helpChats.update((l) => void l.push(newChat(me, name, org, text)));
    void sendMail(helpMail(org.email, org.name, { attendee: name, question: text, at: Date.now() })).catch(() => {});
    return NextResponse.json(await mine(me), { status: 201 });
  }

  let err: string | null = null;
  await helpChats.update(async (l) => {
    const c = l.filter((x: HelpChat) => x.attendee === me && x.open && (!id || x.id === id)).at(-1);
    if (!c) return void (err = "This chat has ended. Start a new one from the assistant.");
    if (b.action === "send") {
      const media = await helpMedia(b.media, c.id, me);
      if (media === null) return void (err = "This file could not be sent. Try again.");
      if (!text && !media) return void (err = "Write a message.");
      c.msgs.push({ from: "attendee", text, at: Date.now(), ...(media ? { media } : {}) });
      c.seenByAttendee = Date.now();
    } else if (b.action === "close") c.open = false;
    else err = "Invalid request.";
  });
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  return NextResponse.json(await mine(me, id));
}

