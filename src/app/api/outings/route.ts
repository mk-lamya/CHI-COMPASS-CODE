import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { promises as fsp } from "node:fs";
import path from "node:path";
import { NAME_ERROR, mayUseName } from "@/lib/identity";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { deviceHash } from "@/lib/social-server";
import { featureEnabled } from "@/lib/settings-store";
import { sha256 } from "@/lib/admin-auth";
import { outingStore, type OutingStored } from "@/lib/server-stores";
import { pushToPeople } from "@/lib/push";
import { ACCESS, PACE, type Access, type OutingPublic, type Pace } from "@/lib/outings";

/**
 * City outings. An attendee offers to visit a place (they become the host); others join, up to `max`.
 * Each person is identified only by a random key kept on their device (stored here as a hash).
 * "How to find me" contact notes are shown only to people in the same group.
 */
const off = () => NextResponse.json({ error: "City outings are not open." }, { status: 404 });
const hashOf = (key: string) => sha256(`outing:${key}`);
const deviceKey = (request: NextRequest) => clean(request.headers.get("x-outing-key"), 100);
const today = () => new Date().toISOString().slice(0, 10);
const dayStr = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** First and last allowed day: the day before the conference to the day after (read once from the programme). */
let windowCache: Promise<{ first: string; last: string }> | null = null;
function confWindow() {
  windowCache ??= fsp
    .readFile(/*turbopackIgnore: true*/ path.join(process.cwd(), "public", "data", "programme.json"), "utf8")
    .then((t) => {
      const m = (JSON.parse(t) as { meta: { start: number; end: number } }).meta;
      return { first: dayStr(m.start - 86400000), last: dayStr(m.end + 2 * 86400000) };
    })
    .catch(() => ({ first: "9999-12-31", last: "0000-01-01" }));
  return windowCache;
}
/** A day attendees can plan for: any day in the conference window, or any future day. */
const allowedDay = async (d: string) => {
  const w = await confWindow();
  return (d >= w.first && d <= w.last) || d >= today();
};

function pub(o: OutingStored, keyHash: string | null): OutingPublic {
  const i = keyHash ? o.members.findIndex((m) => m.keyHash === keyHash) : -1;
  return {
    id: o.id,
    placeId: o.placeId,
    place: o.place,
    day: o.day,
    time: o.time,
    meet: o.meet,
    note: o.note,
    max: o.max,
    pace: o.pace,
    access: o.access,
    host: o.members[0]?.name ?? "",
    people: o.members.map((m) => m.name),
    mine: i === 0 ? "host" : i > 0 ? "joined" : null,
    contacts: i >= 0 ? o.members.filter((m) => m.contact).map((m) => ({ name: m.name, contact: m.contact })) : [],
    createdAt: o.createdAt,
  };
}

async function listFor(keyHash: string | null) {
  // Outings from two days ago or later, soonest first
  const w = await confWindow();
  const recent = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const from = w.first < recent ? w.first : recent; // keep the whole conference window visible
  const list = (await outingStore.read()).filter((o) => o.day >= from && o.members.length);
  return list.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)).map((o) => pub(o, keyHash));
}

export async function GET(request: NextRequest) {
  if (!(await featureEnabled("outings"))) return off();
  const key = deviceKey(request);
  return NextResponse.json(await listFor(key.length >= 20 ? hashOf(key) : null), { headers: { "Cache-Control": "no-store" } });
}

/** Offer an outing. Body: place, placeId?, day, time, meet, note, max, pace, access, name, contact; header x-outing-key. */
export async function POST(request: NextRequest) {
  if (!(await featureEnabled("outings"))) return off();
  if (rateLimited(`outing:${clientIp(request.headers)}`, 8, 30 * 60 * 1000)) return NextResponse.json({ error: "Too many outings. Try again later." }, { status: 429 });
  const key = deviceKey(request);
  if (key.length < 20) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const place = clean(b.place, 80), name = clean(b.name, 60), day = clean(b.day, 10), time = clean(b.time, 5), meet = clean(b.meet, 120);
  if (!(await mayUseName(deviceHash(request), name))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  if (!place || !name || !meet) return NextResponse.json({ error: "Add the place, a meeting point and your name." }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(await allowedDay(day))) return NextResponse.json({ error: "Choose a day around the conference." }, { status: 400 });
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NextResponse.json({ error: "Choose a start time." }, { status: 400 });
  const keyHash = hashOf(key);
  const o: OutingStored = {
    id: randomUUID(),
    placeId: clean(b.placeId, 30) || null,
    place,
    day,
    time,
    meet,
    note: clean(b.note, 300),
    max: Math.min(12, Math.max(2, Math.round(Number(b.max) || 6))),
    pace: (typeof b.pace === "string" && b.pace in PACE ? b.pace : "steady") as Pace,
    access: (typeof b.access === "string" && b.access in ACCESS ? b.access : "partly") as Access,
    members: [{ name, keyHash, contact: clean(b.contact, 120), at: Date.now() }],
    createdAt: Date.now(),
  };
  const res = await outingStore.update((list) => {
    if (list.filter((x) => x.members[0]?.keyHash === keyHash && x.day >= today()).length >= 5) return "You already host 5 outings.";
    if (list.length >= 500) list.splice(0, list.length - 499); // keep the store small
    list.push(o);
    return null;
  });
  if (res) return NextResponse.json({ error: res }, { status: 400 });
  return NextResponse.json(await listFor(keyHash), { status: 201 });
}

/** Join or leave. Body: { id, action: "join" | "leave", name?, contact? }. A host leaving cancels the outing. */
export async function PATCH(request: NextRequest) {
  if (!(await featureEnabled("outings"))) return off();
  if (rateLimited(`outing-join:${clientIp(request.headers)}`, 40, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const key = deviceKey(request);
  if (key.length < 20) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const id = clean(b.id, 60), action = b.action, keyHash = hashOf(key);
  if (action === "join" && !(await mayUseName(deviceHash(request), clean(b.name, 60)))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  let notice: null | { to: string[]; title: string; body: string; url: string } = null;
  const err = await outingStore.update((list) => {
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return "This outing no longer exists.";
    const o = list[i], at = o.members.findIndex((m) => m.keyHash === keyHash);
    if (action === "join") {
      const name = clean(b.name, 60);
      if (!name) return "Add your name in your Profile first.";
      if (at >= 0) return null;
      if (o.members.length >= o.max) return "This outing is full.";
      notice = { to: o.members.map((m) => m.keyHash), title: `${name} joined your outing`, body: `${o.place}: ${o.members.length + 1} going now. Say hi in the group chat.`, url: `/chat?t=ou:${o.id}` };
      o.members.push({ name, keyHash, contact: clean(b.contact, 120), at: Date.now() });
    } else if (action === "leave") {
      const who = o.members[at]?.name ?? "Someone";
      if (at === 0) {
        notice = { to: o.members.slice(1).map((m) => m.keyHash), title: "Outing canceled", body: `${who} canceled the outing to ${o.place}.`, url: "/outings" };
        list.splice(i, 1);
      } else if (at > 0) {
        o.members.splice(at, 1);
        notice = { to: o.members.map((m) => m.keyHash), title: `${who} left your outing`, body: `${o.place}: ${o.members.length} going now.`, url: "/outings" };
      }
    } else return "Invalid request.";
    return null;
  });
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  const n = notice as null | { to: string[]; title: string; body: string; url: string };
  if (n) pushToPeople({ outings: n.to, except: [keyHash] }, { title: n.title, body: n.body, tag: `outing:${id}`, url: n.url });
  return NextResponse.json(await listFor(keyHash));
}
