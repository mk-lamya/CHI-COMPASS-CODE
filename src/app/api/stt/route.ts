import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimited } from "@/lib/json-store";
import { STT_MAX_SECONDS, transcribePcm } from "@/lib/stt";

/**
 * POST /api/stt  (body: 16 kHz mono 16-bit PCM, little-endian, made in the browser by lib/stt-client.ts) → { text }
 * Speech to text with Whisper on this server. Nothing is stored: the audio is transcribed and dropped.
 */
const MAX_BYTES = STT_MAX_SECONDS * 16000 * 2;

export async function POST(request: NextRequest) {
  if (rateLimited(`stt:${clientIp(request.headers)}`, 30, 60_000)) return NextResponse.json({ error: "Too many voice messages at once. Wait a moment." }, { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return NextResponse.json({ error: "That recording is too long." }, { status: 413 });
  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.length > MAX_BYTES) return NextResponse.json({ error: "That recording is too long." }, { status: 413 });
  if (buf.length < 3200 || buf.length % 2) return NextResponse.json({ text: "" }); // under 0.1 s, or not 16-bit audio
  try {
    const t = Date.now();
    const pcm = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);
    const text = await transcribePcm(pcm);
    console.log(`[stt] ${(pcm.length / 16000).toFixed(1)} s of audio in ${((Date.now() - t) / 1000).toFixed(1)} s`);
    return NextResponse.json({ text }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[stt]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Speech recognition is not available right now. Type your message instead." }, { status: 503 });
  }
}
