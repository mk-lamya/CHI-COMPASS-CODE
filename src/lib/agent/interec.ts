/**
 * InteRecAgent backend (Huang et al., "Recommender AI Agent", Microsoft RecAI): the ORIGINAL agent, run on the AI
 * server as an HTTP API (server-kit/interecagent/chi_api.py) with CHI Compass's session table and ranking.
 *   INTERECAGENT_URL  e.g. https://<tunnel to port 8010>     INTERECAGENT_KEY  the same key as on the server
 * Typed questions go to it first; photos keep the app's room-sign pipeline. If it fails, /api/agent falls back to n8n
 * or the built-in agent, so attendees always get an answer.
 */
import type { AgentReply } from "./agent";
import type { Profile } from "./tools";
import { postJson } from "./http";

export const INTEREC_URL = (process.env.INTERECAGENT_URL ?? "").trim().replace(/\/$/, "");
const KEY = (process.env.INTERECAGENT_KEY ?? "").trim();
const auth = (): Record<string, string> => (KEY ? { Authorization: `Bearer ${KEY}` } : {});

/** Is InteRecAgent configured and answering? (2 s) */
export async function interecUp() {
  if (!INTEREC_URL) return false;
  try {
    const r = await fetch(`${INTEREC_URL}/health`, { headers: auth(), signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

/** One turn: the question, the recent conversation and the attendee's preferences (no name or contact). */
export async function viaInterec(message: string, history: { role: "user" | "assistant"; content: string }[], profile: Profile): Promise<AgentReply & { backend: "interecagent" }> {
  // It plans, filters, retrieves and ranks with several LLM calls: allow time (the page shows "still working")
  const d = await postJson<{ reply?: unknown; sessions?: unknown; steps?: unknown }>(`${INTEREC_URL}/chat`, { message, history, profile }, 240_000, auth());
  if (typeof d.reply !== "string" || !d.reply.trim()) throw new Error("InteRecAgent returned no reply");
  const steps = Array.isArray(d.steps)
    ? d.steps
        .filter((s): s is { tool: string; summary?: string } => !!s && typeof (s as { tool?: unknown }).tool === "string")
        .slice(0, 12)
        .map((s) => ({ tool: `InteRecAgent: ${s.tool}`, args: {}, summary: String(s.summary ?? "").slice(0, 300) }))
    : [];
  return {
    reply: d.reply,
    sessions: Array.isArray(d.sessions) ? d.sessions.filter((x): x is number => Number.isInteger(x)).slice(0, 6) : [],
    steps,
    backend: "interecagent",
  };
}
