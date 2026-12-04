import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, isChair, readSession } from "@/lib/admin-auth";
import { outingStore } from "@/lib/server-stores";

/**
 * The conference chair only: see every city outing (contact notes and device keys are never shown here).
 * View only: outings belong to the attendees who run them, so organizers can't remove them (no DELETE).
 */
const view = (list: Awaited<ReturnType<typeof outingStore.read>>) =>
  list
    .map((o) => ({ id: o.id, place: o.place, day: o.day, time: o.time, meet: o.meet, note: o.note, max: o.max, people: o.members.map((m) => m.name), createdAt: o.createdAt }))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));

export async function GET(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!isChair(s.email)) return NextResponse.json({ error: "Only the conference chair can see the outings." }, { status: 403 });
  return NextResponse.json(view(await outingStore.read()), { headers: { "Cache-Control": "no-store" } });
}
