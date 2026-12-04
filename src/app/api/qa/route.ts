import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { NAME_ERROR, mayUseName } from "@/lib/identity";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { award, deviceHash, featureOn, questions, unaward, type QaStored } from "@/lib/social-server";
import { programme } from "@/lib/agent/tools";
import { POINTS, type QaQuestion } from "@/lib/social";

/**
 * Live Q&A. GET ?s=<sessionId> → that session's questions, most upvoted first (answered ones last).
 * GET ?day=YYYY-MM-DD → the questions asked in that day's sessions (each day has its own Q&A).
 * POST { s, text, name? } asks; PATCH { id, action: "vote" | "unvote" | "delete" } (delete: only your own).
 * Organisers mark questions answered or hide them from the dashboard (/api/admin/boards).
 */
const off = () => NextResponse.json({ error: "Live Q&A is not open." }, { status: 404 });

const pub = (list: QaStored[], me: string | null): QaQuestion[] =>
  list
    .filter((q) => !q.hidden)
    .map((q) => ({ id: q.id, s: q.sessionId, text: q.text, name: q.name, votes: q.votes.length, voted: !!me && q.votes.includes(me), mine: !!me && q.keyHash === me, answered: q.answered, at: q.at }))
    .sort((a, b) => Number(a.answered) - Number(b.answered) || b.votes - a.votes || a.at - b.at);
const view = (list: QaStored[], sessionId: number, me: string | null) => pub(list.filter((q) => q.sessionId === sessionId), me);

export async function GET(request: NextRequest) {
  if (!(await featureOn("qa"))) return off();
  const p = await programme();
  const me = deviceHash(request);
  // A conference day's Q&A: every question asked in that day's sessions
  const day = clean(request.nextUrl.searchParams.get("day"), 10);
  if (day) {
    if (!p.days.includes(day)) return NextResponse.json({ error: "That isn’t a conference day." }, { status: 404 });
    const ids = new Set((p.sessionsByDay.get(day) ?? []).map((x) => x.id));
    return NextResponse.json(pub((await questions.read()).filter((q) => ids.has(q.sessionId)), me), { headers: { "Cache-Control": "no-store" } });
  }
  const s = Number(request.nextUrl.searchParams.get("s"));
  if (!p.sessionById.has(s)) return NextResponse.json({ error: "Unknown session." }, { status: 404 });
  return NextResponse.json(view(await questions.read(), s, me), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!(await featureOn("qa"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`qa:${clientIp(request.headers)}`, 10, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many questions. Try again in a few minutes." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const s = Number(b.s), text = clean(b.text, 280), name = clean(b.name, 60);
  if (name && !(await mayUseName(deviceHash(request), name))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  if (!(await programme()).sessionById.has(s)) return NextResponse.json({ error: "Unknown session." }, { status: 404 });
  if (text.length < 5) return NextResponse.json({ error: "Write your question (at least a few words)." }, { status: 400 });
  const q: QaStored = { id: randomUUID(), sessionId: s, text, name, keyHash: me, votes: [], answered: false, at: Date.now() };
  await questions.update((list) => {
    list.push(q);
    if (list.length > 5000) list.splice(0, list.length - 5000);
  });
  await award(me, "question", q.id, POINTS.question);
  return NextResponse.json(view(await questions.read(), s, me), { status: 201 });
}

export async function PATCH(request: NextRequest) {
  if (!(await featureOn("qa"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`qa-vote:${clientIp(request.headers)}`, 120, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = clean(b.id, 60);
  const res = await questions.update((list) => {
    const i = list.findIndex((q) => q.id === id);
    if (i < 0) return { error: "This question no longer exists." };
    const q = list[i];
    if (b.action === "vote" && !q.votes.includes(me)) q.votes.push(me);
    else if (b.action === "unvote") q.votes = q.votes.filter((v) => v !== me);
    else if (b.action === "delete") {
      if (q.keyHash !== me) return { error: "You can only remove your own questions." };
      list.splice(i, 1);
    }
    return { s: q.sessionId, deleted: b.action === "delete" };
  });
  if ("error" in res) return NextResponse.json({ error: res.error }, { status: 400 });
  if (res.deleted) await unaward(me, "question", id);
  return NextResponse.json(view(await questions.read(), res.s, me));
}
