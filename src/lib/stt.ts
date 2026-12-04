/**
 * Speech to text on the app server with Whisper (OpenAI's open model, run locally by transformers.js on the CPU,
 * no GPU or outside service). The model is downloaded once from Hugging Face into .data/hf-cache, then loaded in
 * memory for the life of the server. One transcription runs at a time so the CPU stays free for the app.
 *   STT_MODEL     default onnx-community/whisper-base (multilingual; whisper-tiny is faster, whisper-small more accurate)
 *   STT_LANGUAGE  default "english" (the conference language); set to another Whisper language name if needed
 */
import path from "node:path";

const MODEL = process.env.STT_MODEL?.trim() || "onnx-community/whisper-base";
const LANGUAGE = process.env.STT_LANGUAGE?.trim() || "english";
/** Voice messages are at most 2 minutes */
export const STT_MAX_SECONDS = 125;

type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;
// Kept on globalThis: the server start-up (instrumentation) and the API route are separate bundles, and the model
// must be loaded once per server process, not once per bundle
const g = globalThis as { __chiStt?: { loading: Promise<Asr> | null; queue: Promise<unknown> } };
const s = (g.__chiStt ??= { loading: null, queue: Promise.resolve() });

function model() {
  s.loading ??= (async () => {
    const tf = await import("@huggingface/transformers");
    tf.env.cacheDir = path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "hf-cache");
    const t = Date.now();
    const asr = (await tf.pipeline("automatic-speech-recognition", MODEL, { dtype: "q8", device: "cpu" })) as unknown as Asr;
    console.log(`[stt] ${MODEL} ready in ${((Date.now() - t) / 1000).toFixed(1)} s`);
    return asr;
  })();
  s.loading.catch((e) => {
    console.error("[stt] could not load the model:", e instanceof Error ? e.message : e);
    s.loading = null; // try again next time
  });
  return s.loading;
}

/** Starts loading the model in the background (e.g. when the server starts), so the first attendee doesn't wait. */
export const warmStt = () => void model().catch(() => {});

/** 16 kHz mono 16-bit PCM → text. */
export function transcribePcm(pcm16: Int16Array): Promise<string> {
  const audio = Float32Array.from(pcm16, (v) => v / 32768);
  const run = s.queue.then(async () => {
    const asr = await model();
    const out = await asr(audio, { chunk_length_s: 30, stride_length_s: 5, language: LANGUAGE, task: "transcribe" });
    const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).replace(/\s+/g, " ").trim();
    // Whisper writes these for silence or noise
    return /^(\[.*\]|\(.*\)|you|thank you\.?|\.+)$/i.test(text) ? "" : text;
  });
  s.queue = run.catch(() => {});
  return run;
}
