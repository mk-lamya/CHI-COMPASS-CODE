/**
 * Quick room-sign reading with Tesseract OCR (about 0.3 s, no GPU). Clear signs are matched straight away;
 * only photos it can't read go to the slower vision model. English data ships with the app (no download).
 */
import path from "node:path";
import { createWorker, type Worker } from "tesseract.js";

// The language data sits in node_modules; it is read at run time, not bundled
const LANG_DIR = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");
let workerP: Promise<Worker> | null = null;
const worker = () =>
  (workerP ??= createWorker("eng", 1, {
    langPath: /*turbopackIgnore: true*/ LANG_DIR,
    gzip: true,
    cachePath: path.join(process.cwd(), ".data", "ocr-cache"),
  }).catch((e) => {
    workerP = null;
    throw e;
  }));

/** The text on the photo, or "" if OCR fails or takes more than 15 s. */
export async function quickRead(imageB64: string): Promise<string> {
  try {
    const w = await worker();
    const r = await Promise.race([w.recognize(Buffer.from(imageB64, "base64")), new Promise<null>((ok) => setTimeout(() => ok(null), 15000))]);
    return r ? r.data.text.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  } catch {
    return "";
  }
}
