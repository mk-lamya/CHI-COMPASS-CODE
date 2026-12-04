import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { NAME_ERROR, mayUseName } from "@/lib/identity";
import { clean, clientIp, jsonStore, rateLimited } from "@/lib/json-store";
import { deviceHash } from "@/lib/social-server";
import { featureEnabled } from "@/lib/settings-store";
import type { CommunityProfile } from "@/lib/community";
import { sha256 } from "@/lib/admin-auth";

/**
 * Opt-in attendee community. Attendees choose to publish a small public profile (no email, no phone).
 * Each profile is tied to a private key kept on the attendee's device; only that key can update or remove it.
 */
type Stored = CommunityProfile & { keyHash: string };
const store = jsonStore<Stored>("community.json");
const CONNECT = ["chat", "quiet", "handshake", "text"];

const off = () => NextResponse.json({ error: "The community is not open yet." }, { status: 404 });
const pub = (p: Stored): CommunityProfile => ({ id: p.id, name: p.name, gender: p.gender ?? "unspecified", institution: p.institution, country: p.country, line: p.line, topics: p.topics, connect: p.connect, joinedAt: p.joinedAt });

export async function GET() {
  if (!(await featureEnabled("community"))) return off();
  const list = await store.read();
  return NextResponse.json(list.map(pub), { headers: { "Cache-Control": "no-store" } });
}

/** Join or update. Body: profile fields + `key` (random secret generated on the device). */
export async function POST(request: NextRequest) {
  if (!(await featureEnabled("community"))) return off();
  if (rateLimited(`community:${clientIp(request.headers)}`, 10, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const key = clean(b.key, 100);
  const name = clean(b.name, 60);
  if (!(await mayUseName(deviceHash(request), name))) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  if (key.length < 20) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (!name) return NextResponse.json({ error: "Add your name to join." }, { status: 400 });
  const profile = {
    name,
    gender: (b.gender === "male" || b.gender === "female" ? b.gender : "unspecified") as "male" | "female" | "unspecified",
    institution: clean(b.institution, 120),
    country: clean(b.country, 60),
    line: clean(b.line, 160),
    topics: Array.isArray(b.topics) ? b.topics.filter((t): t is string => typeof t === "string").slice(0, 8) : [],
    connect: Array.isArray(b.connect) ? b.connect.filter((c): c is string => typeof c === "string" && CONNECT.includes(c)) : [],
  };
  const keyHash = sha256(`community:${key}`);
  const saved = await store.update((list) => {
    const i = list.findIndex((p) => p.keyHash === keyHash);
    if (i >= 0) return (list[i] = { ...list[i], ...profile });
    if (list.length >= 10000) throw new Error("full");
    const p: Stored = { id: randomUUID(), keyHash, joinedAt: Date.now(), ...profile };
    list.push(p);
    return p;
  });
  return NextResponse.json(pub(saved));
}

/** Leave the community: removes the profile for this device key. */
export async function DELETE(request: NextRequest) {
  let key = "";
  try {
    key = clean((await request.json())?.key, 100);
  } catch {}
  if (!key) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  const keyHash = sha256(`community:${key}`);
  const removed = await store.update((list) => {
    const i = list.findIndex((p) => p.keyHash === keyHash);
    if (i >= 0) list.splice(i, 1);
    return i >= 0;
  });
  return NextResponse.json({ ok: true, removed });
}
