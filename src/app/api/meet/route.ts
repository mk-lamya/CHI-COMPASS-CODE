import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { NAME_ERROR, mayUseName } from "@/lib/identity";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { award, deviceHash, featureOn, meetProfiles, meetRequests, type MeetProfileStored, type MeetRequestStored } from "@/lib/social-server";
import { MEET_KINDS, POINTS, type MeetKind, type MeetRequestPublic, type MeetState } from "@/lib/social";
import { pushToDevice } from "@/lib/push";

const KIND_TEXT = Object.fromEntries(MEET_KINDS.map((k) => [k.id, k.label.toLowerCase()])) as Record<MeetKind, string>;
/** Phone notification for one attendee; never blocks or fails the request itself. */
const notify = (keyHash: string, title: string, body: string, tag: string) => void pushToDevice(keyHash, { title, body, tag, url: "/meet" }).catch(() => {});

/**
 * Meeting requests. People who opt in publish a short profile saying what they are open to (collaboration,
 * internship, mentoring, other). Others send a request with a message and a suggested time.
 * Contact details ("how to reach me") are revealed to each other only when a request is accepted.
 * GET → MeetState.  POST { action: "profile" | "hide" | "request", … }.  PATCH { id, action: "accept" | "decline" | "cancel", contact? }
 */
const off = () => NextResponse.json({ error: "Meeting requests are not open." }, { status: 404 });
const KINDS = MEET_KINDS.map((k) => k.id);
const topicList = (v: unknown) => (Array.isArray(v) ? v.map((t) => clean(t, 40)).filter(Boolean).slice(0, 8) : []);
const kinds = (v: unknown) => (Array.isArray(v) ? (v.filter((k) => KINDS.includes(k)) as MeetKind[]) : []);

async function state(me: string): Promise<MeetState> {
  const profiles = await meetProfiles.read();
  const reqs = await meetRequests.read();
  const byHash = new Map(profiles.map((p) => [p.keyHash, p]));
  const mine = byHash.get(me);
  const view = (r: MeetRequestStored, incoming: boolean): MeetRequestPublic => {
    const other = incoming ? { name: r.fromName, line: r.fromLine } : { name: byHash.get(r.toHash)?.name ?? "Someone", line: byHash.get(r.toHash)?.line ?? "" };
    const contact = r.status !== "accepted" ? "" : incoming ? r.fromContact : (r.toContact ?? "");
    // For requests to me: what the sender works on, and whether they sent the same words to others
    const topics = incoming ? (r.fromTopics ?? byHash.get(r.fromHash)?.topics ?? []) : [];
    const copies = incoming ? reqs.filter((x) => x.fromHash === r.fromHash && x.message === r.message).length : 1;
    return { id: r.id, topics, copies, kind: r.kind, message: r.message, when: r.when, status: r.status, at: r.at, ...other, contact };
  };
  return {
    profile: mine ? { name: mine.name, line: mine.line, topics: mine.topics, open: mine.open, contact: mine.contact } : null,
    people: profiles
      .filter((p) => p.open.length)
      .sort((a, b) => b.at - a.at)
      .map((p) => ({ id: p.id, name: p.name, line: p.line, topics: p.topics, open: p.open, mine: p.keyHash === me })),
    inbox: reqs.filter((r) => r.toHash === me).sort((a, b) => b.at - a.at).map((r) => view(r, true)),
    sent: reqs.filter((r) => r.fromHash === me).sort((a, b) => b.at - a.at).map((r) => view(r, false)),
  };
}

export async function GET(request: NextRequest) {
  if (!(await featureOn("meetings"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  return NextResponse.json(await state(me), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!(await featureOn("meetings"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`meet:${clientIp(request.headers)}`, 30, 30 * 60 * 1000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.action === "profile") {
    const name = clean(b.name, 60), open = kinds(b.open), contact = clean(b.contact, 160);
    if (!(await mayUseName(me, name))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
    if (!open.length) return NextResponse.json({ error: "Choose at least one kind of meeting you’re open to." }, { status: 400 });
    if (!contact) return NextResponse.json({ error: "Add how people can reach you once you accept (email, phone or where to find you)." }, { status: 400 });
    const topics = topicList(b.topics);
    await meetProfiles.update((list) => {
      const p = list.find((x) => x.keyHash === me);
      const next: MeetProfileStored = { id: p?.id ?? randomUUID(), keyHash: me, name, line: clean(b.line, 120), topics, open, contact, at: Date.now() };
      if (p) Object.assign(p, next);
      else list.push(next);
    });
  } else if (b.action === "hide") {
    await meetProfiles.update((list) => {
      const i = list.findIndex((x) => x.keyHash === me);
      if (i >= 0) list.splice(i, 1);
    });
  } else if (b.action === "request") {
    const to = (await meetProfiles.read()).find((p) => p.id === clean(b.to, 60));
    const kind = KINDS.includes(b.kind as MeetKind) ? (b.kind as MeetKind) : null;
    const fromName = clean(b.name, 60), message = clean(b.message, 500), contact = clean(b.contact, 160);
    if (!to) return NextResponse.json({ error: "This person is no longer taking requests." }, { status: 404 });
    if (to.keyHash === me) return NextResponse.json({ error: "That’s you." }, { status: 400 });
    if (!kind || !to.open.includes(kind)) return NextResponse.json({ error: "Choose a kind of meeting this person is open to." }, { status: 400 });
    if (!(await mayUseName(me, fromName))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
    if (message.length < 10) return NextResponse.json({ error: "Add a short message (why you’d like to meet)." }, { status: 400 });
    if (!contact) return NextResponse.json({ error: "Add how they can reach you if they accept." }, { status: 400 });
    const err = await meetRequests.update((list) => {
      if (list.some((r) => r.fromHash === me && r.toHash === to.keyHash && r.status === "pending")) return "You already have a request waiting with this person.";
      if (list.filter((r) => r.fromHash === me && Date.now() - r.at < 86400000).length >= 15) return "You’ve sent 15 requests today. Try again tomorrow.";
      list.push({ id: randomUUID(), fromHash: me, fromName, fromLine: clean(b.line, 120), fromTopics: topicList(b.topics), toHash: to.keyHash, kind, message, when: clean(b.when, 80), fromContact: contact, status: "pending", at: Date.now() });
      return null;
    });
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    notify(to.keyHash, "New meeting request", `${fromName} would like to meet about ${KIND_TEXT[kind]}. Open CHI Compass to answer.`, `meet-${to.keyHash.slice(0, 8)}`);
  } else return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  return NextResponse.json(await state(me));
}

export async function PATCH(request: NextRequest) {
  if (!(await featureOn("meetings"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = clean(b.id, 60);
  const myContact = (await meetProfiles.read()).find((p) => p.keyHash === me)?.contact ?? "";
  let accepted: MeetRequestStored | null = null;
  const err = await meetRequests.update((list) => {
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) return "This request no longer exists.";
    const r = list[i];
    if (b.action === "cancel") {
      if (r.fromHash !== me) return "Only the sender can cancel.";
      list.splice(i, 1);
      return null;
    }
    if (r.toHash !== me) return "This request isn’t for you.";
    if (r.status !== "pending") return "You already answered this request.";
    if (b.action === "accept") {
      r.status = "accepted";
      r.toContact = clean(b.contact, 160) || myContact;
      accepted = r;
    } else if (b.action === "decline") r.status = "declined";
    else return "Invalid request.";
    return null;
  });
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  if (accepted) {
    const r = accepted as MeetRequestStored;
    const toName = (await meetProfiles.read()).find((p) => p.keyHash === r.toHash)?.name ?? "";
    // The names on the request also name both people on the leaderboard if they have no name there yet
    const ok = async (hash: string, n: string) => (n && (await mayUseName(hash, n)) ? n : undefined);
    await award(r.fromHash, "meeting", r.id, POINTS.meeting, undefined, await ok(r.fromHash, r.fromName));
    await award(r.toHash, "meeting", r.id, POINTS.meeting, undefined, await ok(r.toHash, toName));
    const accepter = toName || "Someone";
    notify(r.fromHash, "Meeting request accepted", `${accepter} accepted your request. You can now see how to reach each other.`, `meet-ok-${r.id.slice(0, 8)}`);
  }
  return NextResponse.json(await state(me));
}
