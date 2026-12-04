import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, readSession } from "@/lib/admin-auth";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { MEDIA_MAX, getMedia, saveMedia, sniff } from "@/lib/chat-media";
import { chatAccess, chatCutoff, chatMessages, deviceHash, featureOn, outingHash } from "@/lib/social-server";
import { helpAccess } from "@/lib/help-desk";

/**
 * Photos and voice messages in chats.
 * POST ?t=<chat> (the file as the body) → { id }, then sent with a message (POST /api/chat { media }).
 * GET ?id= → the file, only for people who can open that chat, and for organizers in group chats (never private ones).
 */
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  const t = clean(request.nextUrl.searchParams.get("t"), 80);
  // Chats with the organizing committee ("help:<id>"): the attendee or the assigned organizer, even when Chats are off
  const help = t.startsWith("help:") ? await helpAccess(t, request) : null;
  if (t.startsWith("help:") && !help?.canSend) return bad("You can’t send files in this chat.", 403);
  if (!help && !(await featureOn("chat"))) return bad("Chats are not open.", 404);
  const me = help?.who ?? deviceHash(request);
  if (!me) return bad("Missing device key.");
  if (rateLimited(`media:${me}`, 8, 60_000) || rateLimited(`media-ip:${clientIp(request.headers)}`, 60, 60_000)) return bad("You’re sending files very fast. Wait a moment.", 429);
  if (!help) {
    const a = await chatAccess(t, me, outingHash(request));
    if (!a) return bad("You can’t open this chat.", 403);
    if (a.blocked) return bad("This chat is closed.", 403);
  }
  const bytes = await readLimited(request, MEDIA_MAX.audio);
  if (!bytes) return bad("This file is too large.", 413);
  const type = sniff(bytes);
  if (!type) return bad("Only photos and voice messages can be sent.", 415);
  if (bytes.length > MEDIA_MAX[type.kind]) return bad("This file is too large.", 413);
  return NextResponse.json({ id: await saveMedia(t, me, bytes, type), kind: type.kind }, { status: 201 });
}

/** Reads the body, and stops as soon as it is larger than allowed. */
async function readLimited(request: NextRequest, max: number) {
  if (Number(request.headers.get("content-length") ?? 0) > max || !request.body) return null;
  const parts: Uint8Array[] = [];
  let n = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

export async function GET(request: NextRequest) {
  const id = clean(request.nextUrl.searchParams.get("id"), 60);
  const doc = id ? await getMedia(id) : null;
  if (doc?.threadId.startsWith("help:")) {
    const h = await helpAccess(doc.threadId, request);
    if (!h || !h.c.msgs.some((m) => m.media?.id === id)) return bad("This file is no longer available.", 404);
    return file(doc);
  }
  const msg = doc && (await chatMessages.read()).find((m) => m.media?.id === id);
  if (!doc || !msg) return bad("This file is no longer available.", 404);
  const organizer = !doc.threadId.startsWith("dm:") && !!readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!organizer) {
    if (!(await featureOn("chat"))) return bad("Chats are not open.", 404);
    const me = deviceHash(request);
    if (!me || msg.hidden || msg.at < (await chatCutoff()) || !(await chatAccess(doc.threadId, me, outingHash(request)))) return bad("This file is no longer available.", 404);
  }
  return file(doc);
}

function file(doc: NonNullable<Awaited<ReturnType<typeof getMedia>>>) {
  return new NextResponse(new Uint8Array(doc.data.buffer), {
    headers: { "Content-Type": doc.mime, "Content-Length": String(doc.data.length()), "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, no-store" },
  });
}
