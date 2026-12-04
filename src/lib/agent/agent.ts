/**
 * The agent loop (InteRecAgent style): plan first, then call tools until the model can answer.
 * Models run locally in Ollama, so questions and photos never leave the organisers' machine.
 *   OLLAMA_URL           default http://localhost:11434 (or a GPU server behind server-kit/ollama-key-proxy.mjs)
 *   OLLAMA_API_KEY       sent as "Authorization: Bearer …" when set (the gateway checks it)
 *   OLLAMA_MODEL         default llama3.1:8b   (reasoning + tool calls)
 *   OLLAMA_VISION_MODEL  default: the first Qwen2.5-VL installed (qwen2.5vl:3b, then qwen2.5vl / :7b), reads the room sign
 */
import { postJson } from "./http";
import { agentPrompt, humanReply, talkPrompt } from "./persona";
import { cleanRead, planFirst, programme, runTool, TOOL_DEFS, type Profile, type RoomHit } from "./tools";

export const OLLAMA = (process.env.OLLAMA_URL ?? "http://localhost:11434").replace(/\/$/, "");
export const MODEL = process.env.OLLAMA_MODEL ?? "llama3.1:8b";
const KEY = process.env.OLLAMA_API_KEY?.trim();
/** Auth header for a key-protected Ollama (none for a local one). */
const auth = (): Record<string, string> => (KEY ? { Authorization: `Bearer ${KEY}` } : {});
const VISION_CHOICES = process.env.OLLAMA_VISION_MODEL ? [process.env.OLLAMA_VISION_MODEL] : ["qwen2.5vl:3b", "qwen2.5vl:latest"];
let vision: string | null = null; // the installed one, found by health()
/** The vision model in use (so the n8n workflow uses the same one). */
export const visionModel = async () => vision ?? ((await health()), vision);
const MAX_ROUNDS = 5;

type ToolCall = { function: { name: string; arguments: Record<string, unknown> | string } };
type Msg = { role: "system" | "user" | "assistant" | "tool"; content: string; images?: string[]; tool_calls?: ToolCall[]; tool_name?: string };
export type Step = { tool: string; args: Record<string, unknown>; summary: string };
export type AgentReply = { reply: string; sessions: number[]; room?: RoomHit; read?: string; steps: Step[] };

async function chat(model: string, messages: Msg[], tools?: unknown, opts: { timeout?: number; ctx?: number; temperature?: number } = {}) {
  // Models stay loaded for an hour: loading the vision model on a CPU is the slow part
  const body = { model, messages, tools, stream: false, keep_alive: "60m", options: { temperature: opts.temperature ?? 0.3, ...(opts.ctx ? { num_ctx: opts.ctx } : {}) } };
  return (await postJson<{ message: Msg }>(`${OLLAMA}/api/chat`, body, opts.timeout ?? 180_000, auth())).message;
}

/** Loads the vision model in the background when someone opens the room agent, so their photo is read sooner. */
let warming: Promise<unknown> | null = null;
export async function warmVision() {
  if (!vision) await health();
  if (!vision || warming) return;
  warming = postJson(`${OLLAMA}/api/generate`, { model: vision, keep_alive: "60m", options: { num_ctx: 2048 } }, 600_000, auth())
    .catch(() => {})
    .finally(() => (warming = null));
}

/** Is Ollama up, and are both models there? Used to decide whether to offer the agent or fall back. */
export async function health() {
  try {
    const r = await fetch(`${OLLAMA}/api/tags`, { headers: auth(), signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`Ollama ${r.status}`); // 401 = wrong or missing OLLAMA_API_KEY
    const names = ((await r.json()) as { models: { name: string }[] }).models.map((m) => m.name);
    const has = (m: string) => names.some((n) => n === m || n === `${m}:latest`);
    vision = VISION_CHOICES.find(has) ?? null;
    return { ok: has(MODEL), vision: !!vision };
  } catch {
    return { ok: false, vision: false };
  }
}

/** Step 1 for photos: the vision model reads only the sign. */
export async function readSign(imageB64: string) {
  if (!vision) await health();
  if (!vision) throw new Error("No vision model installed");
  const m = await chat(vision, [
    {
      role: "user",
      content:
        "This photo was taken at an academic conference. Write the main text you can read in it: a room sign (for example 'Room 112' or 'Auditorium'), a poster or slide title, a name badge or a screen. Reply with that text only, at most three lines. If there is no readable text, reply NONE.",
      images: [imageB64],
    },
  ], undefined, { timeout: 600_000, ctx: 2048 }); // a vision model on CPU can take minutes to load the first time; a small context keeps it fast
  return m.content.trim().replace(/^["'`]+|["'`]+$/g, "").slice(0, 120);
}

const asArgs = (a: ToolCall["function"]["arguments"]) => {
  if (typeof a !== "string") return a ?? {};
  try {
    return JSON.parse(a) as Record<string, unknown>;
  } catch {
    return {};
  }
};

/** Just talking: no lookups are offered, so the model doesn't feel it has to use one. */
export async function smallTalk(message: string, history: { role: "user" | "assistant"; content: string }[], prof: Profile): Promise<AgentReply> {
  const p = await programme();
  const m = await chat(MODEL, [{ role: "system", content: talkPrompt(p, prof) }, ...history.slice(-6), { role: "user", content: message }], undefined, { temperature: 0.6, timeout: 60_000 });
  return { reply: humanReply(m.content, p) || "Hey! What's on your mind?", sessions: [], steps: [] };
}

export async function runAgent(input: { message: string; history: { role: "user" | "assistant"; content: string }[]; image?: string; read?: string; profile: Profile }): Promise<AgentReply> {
  const p = await programme();
  const prof = input.profile;
  const steps: Step[] = [];
  let bus: number[] = [];
  let room: RoomHit | undefined;
  let read: string | undefined;

  const messages: Msg[] = [{ role: "system", content: agentPrompt(p, prof) }, ...input.history.slice(-8)];
  const question = input.message.trim() || (input.image || input.read ? "(The attendee sent this photo without a question. Say briefly what it shows that matters at the conference and how you can help.)" : "");

  // Plan first: a photo is read by the vision model, then the room lookup (and ranking, for "what suits me")
  // runs before the language model starts. The model explains, and can still call more tools.
  // A sign already read by quick OCR skips the (slow) vision model
  if (input.read) read = cleanRead(input.read);
  else if (input.image) read = cleanRead(await readSign(input.image));
  const plan = planFirst(p, prof, input.message, read);
  if (read != null) steps.push({ tool: "read_room_sign", args: {}, summary: plan.room ? `The sign says “${read}”.` : `Could not match the sign (“${read}”) to a room.` });
  messages.push({ role: "user", content: plan.note ? `[${plan.note}] ${question}` : question });
  for (const c of plan.calls) {
    steps.push({ tool: c.name, args: c.args, summary: c.summary });
    messages.push(
      { role: "assistant", content: "", tool_calls: [{ function: { name: c.name, arguments: c.args } }] },
      { role: "tool", tool_name: c.name, content: JSON.stringify(c.data).slice(0, 6000) }
    );
  }
  bus = plan.candidates;
  room = plan.room;
  // The room they asked for doesn't exist: no room badge, even if the model then looks up a lookalike
  const noSuchRoom = plan.calls.some((c) => (c.data as { noSuchRoom?: boolean } | null)?.noSuchRoom);

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const m = await chat(MODEL, messages, TOOL_DEFS);
    if (!m.tool_calls?.length) {
      return { reply: humanReply(m.content, p) || "Hmm, I couldn't find that one. Could you say it another way?", sessions: noSuchRoom ? [] : bus.slice(0, 6), room, read, steps };
    }
    messages.push({ role: "assistant", content: m.content ?? "", tool_calls: m.tool_calls });
    for (const call of m.tool_calls.slice(0, 3)) {
      const args = asArgs(call.function.arguments);
      const r = runTool(call.function.name, args, p, prof, bus, input.message);
      if (r.candidates?.length) bus = r.candidates;
      if (r.room && !noSuchRoom) room = r.room;
      steps.push({ tool: call.function.name, args, summary: r.summary });
      messages.push({ role: "tool", tool_name: call.function.name, content: JSON.stringify(r.data).slice(0, 6000) });
    }
  }
  // Out of rounds: answer from what was found
  return { reply: steps.at(-1)?.summary ?? "Hmm, I couldn't find that one. Could you say it another way?", sessions: bus.slice(0, 6), room, read, steps };
}
