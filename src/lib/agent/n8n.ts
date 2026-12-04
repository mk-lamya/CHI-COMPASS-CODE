/**
 * Optional n8n backend. When N8N_AGENT_URL is set (the production URL of the "CHI Compass room agent" webhook,
 * e.g. http://localhost:5678/webhook/room-agent), questions and photos go to the n8n workflow, which runs the same
 * models (Qwen2.5-VL for the sign, Llama 3.1 for the agent) and calls this app's tools at /api/agent/tools.
 * If n8n is down or fails, /api/agent falls back to the built-in agent loop, so attendees still get an answer.
 */
import type { AgentReply } from "./agent";
import { HttpError, postJson } from "./http";

/**
 * Should the app try its own agent after n8n failed? Yes if n8n couldn't be reached or has no such webhook,
 * and for typed questions (cheap). Not for a photo that n8n was already working on: reading it again in parallel
 * would only slow both down.
 */
export const shouldFallBack = (e: unknown, hasImage: boolean) => {
  const x = e as HttpError;
  const unreachable = ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(x?.code ?? "") || x?.status === 404;
  return unreachable || !hasImage;
};

export const N8N_URL = process.env.N8N_AGENT_URL?.trim() || "";

export async function viaN8n(body: unknown): Promise<AgentReply & { backend: "n8n" }> {
  const d = await postJson<Partial<AgentReply>>(N8N_URL, body, 660_000);
  if (typeof d.reply !== "string") throw new Error("n8n returned no reply");
  return {
    reply: d.reply,
    sessions: Array.isArray(d.sessions) ? d.sessions.filter(Number.isInteger).slice(0, 6) : [],
    room: d.room,
    read: d.read,
    steps: Array.isArray(d.steps) ? d.steps.slice(0, 12) : [],
    backend: "n8n",
  };
}

export async function n8nUp() {
  if (!N8N_URL) return false;
  try {
    // n8n answers on /healthz at the server root
    const r = await fetch(new URL("/healthz", N8N_URL), { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}
