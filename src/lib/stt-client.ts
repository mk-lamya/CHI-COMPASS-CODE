"use client";
/**
 * Speech to text in the browser: record the microphone, turn the recording into 16 kHz mono 16-bit audio on the
 * device (no ffmpeg needed on the server), and send only that to /api/stt, where Whisper transcribes it.
 * The server keeps nothing. Used by Ask Compass (voice input) and for chat voice message transcripts.
 */

/** Can this browser record audio? (needs a secure address: https or localhost) */
export const canRecord = () =>
  typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined" && typeof AudioContext !== "undefined";

const audioType = () => ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));

/** Any recording (webm, mp4, ogg…) → 16 kHz mono 16-bit PCM, decoded by the browser itself. */
export async function toPcm16(blob: Blob): Promise<ArrayBuffer> {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const n = decoded.length;
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let c = 0; c < decoded.numberOfChannels; c++) v += decoded.getChannelData(c)[i];
      v = Math.max(-1, Math.min(1, v / decoded.numberOfChannels));
      out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    return out.buffer;
  } finally {
    void ctx.close();
  }
}

/** The words in a recording ("" if nothing was understood). Throws with a readable message if the server can't. */
export async function transcribe(blob: Blob): Promise<string> {
  const r = await fetch("/api/stt", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await toPcm16(blob) });
  const j = (await r.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!r.ok) throw new Error(j.error ?? "Speech recognition is not available right now.");
  return (j.text ?? "").trim();
}

export type Capture = { stop: () => void; cancel: () => void; done: Promise<Blob | null> };

/**
 * Records one spoken message. It ends by itself 1.5 s after the attendee stops talking (or after `maxMs`),
 * or when stop() is called; cancel() throws the recording away. `done` gives the recording, or null if nothing was said.
 */
export async function recordUtterance({ maxMs = 20_000, silenceMs = 1500, waitMs = 8000 } = {}): Promise<Capture> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = audioType();
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  let cancelled = false;
  let heard = false;

  // Loudness, to notice when the attendee starts and stops talking
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const started = Date.now();
  let quietSince = Date.now();
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    const rms = Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length);
    const now = Date.now();
    if (rms > 0.02) {
      heard = true;
      quietSince = now;
    }
    if ((heard && now - quietSince > silenceMs) || now - started > maxMs || (!heard && now - started > waitMs)) finish();
  }, 100);

  const finish = () => rec.state === "recording" && rec.stop();
  const done = new Promise<Blob | null>((resolve) => {
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      resolve(cancelled || !heard || !chunks.length ? null : new Blob(chunks, { type: rec.mimeType || type || "audio/webm" }));
    };
  });
  rec.start();
  return {
    stop: () => {
      heard = true; // the attendee decided they're done: transcribe what was recorded
      finish();
    },
    cancel: () => {
      cancelled = true;
      finish();
    },
    done,
  };
}
