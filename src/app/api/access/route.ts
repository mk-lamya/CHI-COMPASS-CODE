import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimited } from "@/lib/json-store";
import { accessKey, accessStore, purgeAccess } from "@/lib/access-server";
import { isNeed } from "@/lib/access";
import { programme } from "@/lib/agent/tools";

/**
 * An attendee's access needs, only while they choose to share them.
 * PUT { needs, sessions } → share (sessions = the ones in their plan).  DELETE → stop sharing, removed at once.
 */
export async function PUT(request: NextRequest) {
  const who = accessKey(request);
  if (!who) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`access:${who}`, 120, 10 * 60_000) || rateLimited(`access-ip:${clientIp(request.headers)}`, 2000, 10 * 60_000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const needs = Array.isArray(b.needs) ? [...new Set(b.needs.filter(isNeed))] : [];
  if (!needs.length) return NextResponse.json({ error: "Choose at least one access need." }, { status: 400 });
  await purgeAccess();
  const p = await programme();
  const sessions = Array.isArray(b.sessions) ? [...new Set(b.sessions.filter((x): x is number => Number.isInteger(x) && p.sessionById.has(x as number)))].slice(0, 200) : [];
  await accessStore.update((l) => {
    const row = { who, needs, sessions, at: Date.now() };
    const i = l.findIndex((x) => x.who === who);
    if (i >= 0) l[i] = row;
    else l.push(row);
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const who = accessKey(request);
  if (!who) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  await accessStore.update((l) => void l.splice(0, l.length, ...l.filter((x) => x.who !== who)));
  return NextResponse.json({ ok: true });
}
