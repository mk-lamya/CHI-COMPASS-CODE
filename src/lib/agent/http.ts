/**
 * POST JSON and wait up to `timeoutMs` for the answer. Node's built-in fetch gives up after 300 s of waiting for
 * response headers whatever AbortSignal says, and a vision model loading on a laptop CPU can take longer than that.
 * `node:http` has no such limit, so the agent uses this for Ollama and n8n.
 */
import http from "node:http";
import https from "node:https";

export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
  }
}

export function postJson<T>(url: string, body: unknown, timeoutMs: number, extraHeaders: Record<string, string> = {}): Promise<T> {
  const u = new URL(url);
  const data = Buffer.from(JSON.stringify(body));
  const lib = u.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(u, { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": data.length, ...extraHeaders } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        if ((res.statusCode ?? 500) >= 400) return reject(new HttpError(`${res.statusCode}: ${text.slice(0, 200)}`, res.statusCode ?? 500));
        try {
          resolve(JSON.parse(text) as T);
        } catch {
          reject(new HttpError("Not JSON: " + text.slice(0, 120), 502));
        }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new HttpError(`No answer after ${Math.round(timeoutMs / 1000)} s`, 504, "TIMEOUT")));
    req.on("error", (e: NodeJS.ErrnoException) => reject(e instanceof HttpError ? e : new HttpError(e.message, 0, e.code)));
    req.end(data);
  });
}
