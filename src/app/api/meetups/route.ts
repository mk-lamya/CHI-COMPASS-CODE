import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { NAME_ERROR, mayUseName } from "@/lib/identity";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { award, confDay, deviceHash, featureOn, icebreakers, meetups, unaward, type IcebreakerStored, type MeetupStored } from "@/lib/social-server";
import { POINTS, type IcebreakerPost, type MeetupPublic } from "@/lib/social";
import { currentPrompt } from "@/lib/icebreaker";
import { programme } from "@/lib/agent/tools";
import { pushToPeople } from "@/lib/push";

/**
 * Meetups (small gatherings at the venue) and the icebreaker board (answers to the question the organizers chose).
 * GET → { meetups, prompt, posts }   POST { type: "meetup", … } | { type: "icebreaker", promptId, text, name }
 * PATCH { id, action: "join" | "leave" | "wave" | "unwave" | "delete", name? }
 */
const off = () => NextResponse.json({ error: "Meetups are not open." }, { status: 404 });

const pubMeetup = (m: MeetupStored, me: string | null): MeetupPublic => {
  const i = me ? m.members.findIndex((x) => x.keyHash === me) : -1;
  return { id: m.id, title: m.title, topic: m.topic, day: m.day, time: m.time, place: m.place, note: m.note, max: m.max, host: m.members[0]?.name ?? "", people: m.members.map((x) => x.name), mine: i === 0 ? "host" : i > 0 ? "joined" : null, at: m.at };
};
const pubPost = (x: IcebreakerStored, me: string | null): IcebreakerPost => ({ id: x.id, promptId: x.promptId, text: x.text, name: x.name, waves: x.waves.length, waved: !!me && x.waves.includes(me), mine: !!me && x.keyHash === me, at: x.at });

async function state(me: string | null) {
  const today = await confDay();
  const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
  // Keep the whole conference visible (and anything from yesterday on), like City outings
  const first = (await programme()).days[0] ?? yesterday;
  const from = first < yesterday ? first : yesterday;
  const ms = (await meetups.read()).filter((m) => m.day >= from && m.members.length).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  const prompt = await currentPrompt();
  const posts = (await icebreakers.read()).filter((x) => x.promptId === prompt?.id).sort((a, b) => b.waves.length - a.waves.length || b.at - a.at).slice(0, 300);
  return { meetups: ms.map((m) => pubMeetup(m, me)), prompt, posts: posts.map((x) => pubPost(x, me)) };
}

export async function GET(request: NextRequest) {
  if (!(await featureOn("meetups"))) return off();
  return NextResponse.json(await state(deviceHash(request)), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!(await featureOn("meetups"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`meetup:${clientIp(request.headers)}`, 12, 30 * 60 * 1000)) return NextResponse.json({ error: "Too many posts. Try again later." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = clean(b.name, 60);
  if (!(await mayUseName(me, name))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  if (!name) return NextResponse.json({ error: "Add the name to show." }, { status: 400 });
  if (b.type === "meetup") {
    const title = clean(b.title, 80), place = clean(b.place, 100), day = clean(b.day, 10), time = clean(b.time, 5);
    if (!title || !place) return NextResponse.json({ error: "Add a title and where to meet." }, { status: 400 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NextResponse.json({ error: "Choose a day and time." }, { status: 400 });
    const m: MeetupStored = { id: randomUUID(), title, topic: clean(b.topic, 40), day, time, place, note: clean(b.note, 240), max: Math.min(30, Math.max(2, Math.round(Number(b.max) || 8))), members: [{ name, keyHash: me }], at: Date.now() };
    const err = await meetups.update((list) => {
      if (list.filter((x) => x.members[0]?.keyHash === me && x.day >= day).length >= 5) return "You already host 5 upcoming meetups.";
      list.push(m);
      if (list.length > 1000) list.splice(0, list.length - 1000);
      return null;
    });
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    await award(me, "meetup", m.id, POINTS.meetupHost, day);
  } else if (b.type === "icebreaker") {
    const promptId = clean(b.promptId, 20), text = clean(b.text, 280);
    const prompt = await currentPrompt();
    if (!prompt) return NextResponse.json({ error: "There is no question to answer right now." }, { status: 400 });
    if (prompt.id !== promptId) return NextResponse.json({ error: "The organizers have just changed the question. Here is the new one.", ...(await state(me)) }, { status: 409 });
    if (text.length < 3) return NextResponse.json({ error: "Write your answer." }, { status: 400 });
    const post: IcebreakerStored = { id: randomUUID(), promptId, text, name, keyHash: me, waves: [], at: Date.now() };
    await icebreakers.update((list) => {
      list.push(post);
      if (list.length > 3000) list.splice(0, list.length - 3000);
    });
    await award(me, "icebreaker", promptId, POINTS.icebreaker); // once per question
  } else return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  return NextResponse.json(await state(me), { status: 201 });
}

export async function PATCH(request: NextRequest) {
  if (!(await featureOn("meetups"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`meetup-act:${clientIp(request.headers)}`, 120, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = clean(b.id, 60), action = b.action;
  let err: string | null = null;
  let notice: null | { to: string[]; title: string; body: string; url: string } = null;
  if (action === "join" && !(await mayUseName(me, clean(b.name, 60)))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  if (action === "join" || action === "leave") {
    let day = "";
    err = await meetups.update((list) => {
      const i = list.findIndex((m) => m.id === id);
      if (i < 0) return "This meetup no longer exists.";
      const m = list[i], at = m.members.findIndex((x) => x.keyHash === me);
      day = m.day;
      if (action === "join") {
        const name = clean(b.name, 60);
        if (!name) return "Add the name to show.";
        if (at >= 0) return null;
        if (m.members.length >= m.max) return "This meetup is full.";
        notice = { to: m.members.map((x) => x.keyHash), title: `${name} joined your meetup`, body: `${m.title}: ${m.members.length + 1} people now.`, url: `/chat?t=mu:${m.id}` };
        m.members.push({ name, keyHash: me });
      } else if (at === 0) {
        // the host leaving cancels it
        notice = { to: m.members.slice(1).map((x) => x.keyHash), title: "Meetup canceled", body: `${m.members[0].name} canceled “${m.title}”.`, url: "/meetups" };
        list.splice(i, 1);
      } else if (at > 0) {
        const who = m.members[at].name;
        m.members.splice(at, 1);
        notice = { to: m.members.map((x) => x.keyHash), title: `${who} left your meetup`, body: `${m.title}: ${m.members.length} people now.`, url: "/meetups" };
      }
      return null;
    });
    if (!err) await (action === "join" ? award(me, "meetup", id, POINTS.meetupJoin, day) : unaward(me, "meetup", id));
  } else if (action === "wave" || action === "unwave" || action === "delete") {
    err = await icebreakers.update((list) => {
      const i = list.findIndex((x) => x.id === id);
      if (i < 0) return "This answer no longer exists.";
      const x = list[i];
      if (action === "wave" && !x.waves.includes(me) && x.keyHash !== me) {
        x.waves.push(me);
        notice = { to: [x.keyHash], title: "Someone waved at you 👋", body: `They liked your icebreaker answer: “${x.text.slice(0, 80)}”. Wave back on Meetups & icebreakers.`, url: "/meetups" };
      }
      if (action === "unwave") x.waves = x.waves.filter((w) => w !== me);
      if (action === "delete") {
        if (x.keyHash !== me) return "You can only remove your own answers.";
        list.splice(i, 1);
      }
      return null;
    });
  } else err = "Invalid request.";
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  const n = notice as null | { to: string[]; title: string; body: string; url: string };
  if (n) pushToPeople({ devices: n.to, except: [me] }, { title: n.title, body: n.body, tag: `meetup:${id}`, url: n.url });
  return NextResponse.json(await state(me));
}
