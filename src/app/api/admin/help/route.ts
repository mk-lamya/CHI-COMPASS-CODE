import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, isChair, readSession } from "@/lib/admin-auth";
import { findById, updateOrganiser } from "@/lib/organiser-store";
import { clean } from "@/lib/json-store";
import { helpChats, helpMedia, team, unread, type HelpStatus } from "@/lib/help-desk";
import { pushToDevice } from "@/lib/push";

/**
 * Help chats, organizer side. A team member sees the chats assigned to them; the conference chair sees every chat.
 * GET                                    → { me: { status }, team (available first), chats }
 * POST { action: "status", status, member? } → my availability: available | busy | away; the chair may also set a member's (member)
 * POST { action: "send", id, text }      → reply to an attendee (they get a phone notification)
 * POST { action: "seen" | "close", id }  → mark read / end the chat
 */
async function who(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  const o = s ? await findById(s.sub) : null;
  return o ? { o, chair: isChair(o.email) } : null;
}

async function state(id: string, chair: boolean) {
  const all = (await helpChats.read()).filter((c) => chair || c.orgId === id).sort((a, b) => Number(b.open) - Number(a.open) || (b.msgs.at(-1)?.at ?? b.at) - (a.msgs.at(-1)?.at ?? a.at));
  const chats = all.slice(0, 100).map(({ attendee: _a, ...c }) => (void _a, { ...c, unread: c.orgId === id ? unread({ ...c, attendee: "" }, "organiser") : 0 }));
  return { team: (await team()).map(({ email: _e, ...t }) => (void _e, t)), chats };
}

export async function GET(request: NextRequest) {
  const w = await who(request);
  if (!w) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  return NextResponse.json({ me: { id: w.o.id, status: w.o.status ?? "available", chair: w.chair }, ...(await state(w.o.id, w.chair)) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const w = await who(request);
  if (!w) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { action?: string; status?: string; id?: string; text?: unknown; member?: string; media?: unknown };

  if (b.action === "status") {
    if (!["available", "busy", "away"].includes(b.status ?? "")) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    // Everyone sets their own status; the chair can also set any team member's
    const target = w.chair && b.member ? b.member : w.o.id;
    if (!(await team()).some((m) => m.id === target)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    await updateOrganiser(target, () => ({ status: b.status as HelpStatus }));
    const me = target === w.o.id ? { ...w.o, status: b.status as HelpStatus } : w.o;
    return NextResponse.json({ me: { id: w.o.id, status: me.status ?? "available", chair: w.chair }, ...(await state(w.o.id, w.chair)) });
  }

  const text = clean(b.text, 1000);
  let err: string | null = null;
  let notify: string | null = null;
  await helpChats.update(async (l) => {
    const c = l.find((x) => x.id === b.id);
    // Only the assigned organizer answers; the chair can read every chat and close any of them
    if (!c || (c.orgId !== w.o.id && !(w.chair && b.action === "close"))) return void (err = "This chat isn't yours.");
    if (b.action === "send") {
      if (!c.open) return void (err = "This chat has ended.");
      const media = await helpMedia(b.media, c.id, `org:${w.o.id}`);
      if (media === null) return void (err = "This file could not be sent. Try again.");
      if (!text && !media) return void (err = "Write a message.");
      c.msgs.push({ from: "organiser", text, at: Date.now(), ...(media ? { media } : {}) });
      c.seenByOrg = Date.now();
      notify = c.attendee;
    } else if (b.action === "seen") c.seenByOrg = Date.now();
    else if (b.action === "close") c.open = false;
    else err = "Invalid request.";
  });
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  if (notify) void pushToDevice(notify, { title: `${w.o.name} (CHI organizer) replied`, body: text.slice(0, 120) || "Sent a photo or a voice message", tag: `help-${b.id}`, url: "/help" }).catch(() => {});
  return NextResponse.json({ me: { id: w.o.id, status: w.o.status ?? "available", chair: w.chair }, ...(await state(w.o.id, w.chair)) });
}
