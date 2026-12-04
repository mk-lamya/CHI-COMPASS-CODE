import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { featureEnabled } from "@/lib/settings-store";
import { feedbackStore } from "@/lib/server-stores";
import { sha256 } from "@/lib/admin-auth";
import { LIKED, OVERALL, type DayFeedback } from "@/lib/issues";

/**
 * Anonymous feedback: one answer per conference day, plus one for the whole conference ("overall").
 * No name, email or account. A random key kept on the device (stored here only as a hash) lets the same
 * device see and edit its own answers.
 */
const off = () => NextResponse.json({ error: "Feedback is not open." }, { status: 404 });
const keyOf = (request: NextRequest) => {
  const k = clean(request.headers.get("x-feedback-key"), 100);
  return k.length >= 20 ? sha256(`feedback:${k}`) : null;
};
const mine = (f: DayFeedback) => ({ day: f.day, rating: f.rating, pace: f.pace, liked: f.liked, comment: f.comment, recommend: f.recommend, access: f.access, at: f.at, updatedAt: f.updatedAt });
const score = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** This device's own answers (to show them and allow edits). */
export async function GET(request: NextRequest) {
  if (!(await featureEnabled("feedback"))) return off();
  const key = keyOf(request);
  if (!key) return NextResponse.json([]);
  return NextResponse.json((await feedbackStore.read()).filter((f) => f.keyHash === key).map(mine), { headers: { "Cache-Control": "no-store" } });
}

/** Send or update an answer (same device + same day = edit). */
export async function POST(request: NextRequest) {
  if (!(await featureEnabled("feedback"))) return off();
  if (rateLimited(`feedback:${clientIp(request.headers)}`, 30, 60 * 60 * 1000)) return NextResponse.json({ error: "Too many submissions. Try again later." }, { status: 429 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const day = clean(b.day, 10);
  const overall = day === OVERALL;
  const rating = score(b.rating, 1, 5);
  if ((!overall && !/^\d{4}-\d{2}-\d{2}$/.test(day)) || rating == null) return NextResponse.json({ error: "Choose a rating from 1 to 5." }, { status: 400 });
  const entry = {
    day,
    rating,
    pace: (b.pace === "too-much" || b.pace === "too-little" ? b.pace : "right") as DayFeedback["pace"],
    liked: Array.isArray(b.liked) ? b.liked.filter((x): x is string => typeof x === "string" && x in LIKED) : [],
    comment: clean(b.comment, 800),
    recommend: overall ? score(b.recommend, 0, 10) ?? undefined : undefined,
    access: overall ? score(b.access, 1, 5) ?? undefined : undefined,
  };
  const key = keyOf(request);
  const saved = await feedbackStore.update((list) => {
    const i = key ? list.findIndex((f) => f.keyHash === key && f.day === day) : -1;
    if (i >= 0) return (list[i] = { ...list[i], ...entry, updatedAt: Date.now() });
    const f: DayFeedback = { id: randomUUID(), ...entry, at: Date.now(), keyHash: key ?? undefined };
    list.push(f);
    return f;
  });
  return NextResponse.json(mine(saved), { status: 201 });
}
