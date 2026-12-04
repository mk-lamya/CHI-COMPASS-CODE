import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimited } from "@/lib/json-store";
import { pushSubs, vapidKeys } from "@/lib/push";
import { deviceHash, outingHash } from "@/lib/social-server";

/** GET → { publicKey }.  POST { subscription } → subscribe this device.  DELETE { endpoint } → unsubscribe. */
export async function GET() {
  return NextResponse.json({ publicKey: (await vapidKeys()).publicKey });
}

const valid = (s: unknown): s is { endpoint: string; keys: { p256dh: string; auth: string } } => {
  const x = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  return typeof x?.endpoint === "string" && /^https:\/\//.test(x.endpoint) && x.endpoint.length < 1000 && typeof x.keys?.p256dh === "string" && typeof x.keys?.auth === "string";
};

export async function POST(request: NextRequest) {
  if (rateLimited(`push:${clientIp(request.headers)}`, 20, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { subscription?: unknown };
  if (!valid(b.subscription)) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  const s = b.subscription;
  await pushSubs.update((list) => {
    const i = list.findIndex((x) => x.endpoint === s.endpoint);
    // Linked to this device's hashed Connect key (if it sent one), so requests for this attendee reach this phone
    const keyHash = deviceHash(request) ?? undefined;
    const ou = outingHash(request) ?? undefined; // and its outings key, so outing groups reach it
    const row = { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) }, at: Date.now(), ...(keyHash ? { keyHash } : {}), ...(ou ? { outingHash: ou } : {}) };
    if (i >= 0) list[i] = row;
    else list.push(row);
    if (list.length > 50000) list.splice(0, list.length - 50000);
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as { endpoint?: unknown };
  if (typeof b.endpoint === "string") await pushSubs.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.endpoint !== b.endpoint)));
  return NextResponse.json({ ok: true });
}
