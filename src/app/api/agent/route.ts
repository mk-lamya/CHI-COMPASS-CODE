import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { health, runAgent, smallTalk, visionModel, warmVision } from "@/lib/agent/agent";
import { agentPrompt, humanReply, isSmallTalk, withContext } from "@/lib/agent/persona";
import { cleanProfile, findRoom, planFirst, programme } from "@/lib/agent/tools";
import { quickRead } from "@/lib/agent/ocr";
import { N8N_URL, n8nUp, shouldFallBack, viaN8n } from "@/lib/agent/n8n";
import { INTEREC_URL, interecUp, viaInterec } from "@/lib/agent/interec";

/**
 * GET  /api/agent → { ok, vision, backend }: is the local model running? The app falls back to the on-device assistant if not.
 *      ?warm=1 also starts loading the vision model, so a photo taken right after is read sooner.
 * POST /api/agent { message, history, image?, profile } → { reply, sessions, room, read, steps }, or after 20 s
 *      202 { pending, job } — then GET /api/agent?job=<id> until the answer is there
 * With N8N_AGENT_URL set, the n8n workflow answers (n8n/room-agent.workflow.json); the built-in loop is the fallback.
 * Nothing is stored: the question, the photo and the profile are used for this answer only.
 */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("job");
  if (id) {
    sweep();
    const j = jobs.get(id);
    if (!j) return NextResponse.json({ error: "This answer is no longer available. Ask again." }, { status: 404 });
    if (!j.done) return NextResponse.json({ pending: true, job: id }, { status: 202, headers: { "Cache-Control": "no-store" } });
    jobs.delete(id);
    return NextResponse.json(j.done.body, { status: j.done.status, headers: { "Cache-Control": "no-store" } });
  }
  const [h, n8n, interec] = await Promise.all([health(), n8nUp(), interecUp()]);
  if (h.vision && request.nextUrl.searchParams.get("warm")) void warmVision();
  // Photos are offered whenever the agent is online: quick OCR reads room signs on the app server (no GPU or vision
  // model needed); the vision model, when installed, reads the harder ones. visionModel says whether it is there.
  // InteRecAgent answers typed questions when it is up (photos stay with the app's room-sign pipeline)
  return NextResponse.json(
    { ...h, ok: h.ok || interec, vision: h.ok, visionModel: h.vision, backend: interec ? "interecagent" : n8n ? "n8n" : "app" },
    { headers: { "Cache-Control": "no-store" } }
  );
}

const MAX_IMAGE = 4_000_000; // base64 characters (~3 MB photo); the app sends ~640 px JPEGs

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.slice(0, 1000) : "";
  const image = typeof body.image === "string" ? body.image.replace(/^data:image\/\w+;base64,/, "") : undefined;
  if (image && (image.length > MAX_IMAGE || !/^[A-Za-z0-9+/=]+$/.test(image))) return NextResponse.json({ error: "That photo is too large or not an image." }, { status: 413 });
  if (!message && !image) return NextResponse.json({ error: "Ask a question or add a photo." }, { status: 400 });
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((m): m is { role: "user" | "assistant"; content: string } => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }))
    .slice(-8);
  const job = { id: randomUUID(), at: Date.now(), done: null as Answer | null };
  jobs.set(job.id, job);
  void answer(message, history, image, body.profile).then(
    (r) => (job.done = r),
    () => (job.done = { status: 503, body: { error: "The agent is not available right now." } })
  );
  // Most answers are back within seconds. If not, reply with a ticket and let the page check back, so no
  // tunnel or proxy in between (VS Code dev tunnels, Cloudflare…) cuts the connection while the model works.
  for (let waited = 0; waited < 20000 && !job.done; waited += 250) await new Promise((ok) => setTimeout(ok, 250));
  if (!job.done) return NextResponse.json({ pending: true, job: job.id }, { status: 202, headers: { "Cache-Control": "no-store" } });
  jobs.delete(job.id);
  return NextResponse.json(job.done.body, { status: job.done.status, headers: { "Cache-Control": "no-store" } });
}

type Answer = { status: number; body: unknown };
/** Answers still being worked on, for up to 15 minutes (in memory: one server process). */
const jobs = new Map<string, { id: string; at: number; done: Answer | null }>();
const sweep = () => jobs.forEach((j, id) => Date.now() - j.at > 15 * 60000 && jobs.delete(id));

async function answer(message: string, history: { role: "user" | "assistant"; content: string }[], image: string | undefined, profile: unknown): Promise<Answer> {
  // Photos: the vision model reads them whenever one is installed. Quick OCR (Tesseract, ~0.5 s) misreads digits
  // (a "112" sign read as "113", a real room, so it looked certain), so OCR alone is used only without a vision model;
  // with one, OCR's reading is kept as the fallback in case the AI path fails.
  const t0 = Date.now();
  let read: string | undefined;
  let ocrRead: string | undefined;
  let photo = image;
  const vision = image ? await visionModel() : null;
  if (image) {
    const text = await quickRead(image);
    const hits = text ? findRoom(text, await programme()) : [];
    if (hits[0] && (hits[0].score >= 10 || (hits[0].score >= 4 && hits[1]?.score !== hits[0].score))) ocrRead = text;
    if (!vision && ocrRead) {
      read = ocrRead;
      photo = undefined;
    }
    console.log(
      `[agent] photo: quick read ${ocrRead ? `suggests ${hits[0].name}` : "found no clear room"}; ${vision ? `the vision model (${vision}) reads it` : ocrRead ? "no vision model, using the quick read" : "no vision model"} (${Date.now() - t0} ms)`
    );
  }
  // No vision model on the AI server (e.g. CPU only): a photo OCR couldn't read gets a friendly question, not an error
  if (photo && !vision) {
    console.log("[agent] photo: no vision model installed, asking for the room number");
    return {
      status: 200,
      body: { reply: "I couldn’t read that photo clearly. What does the sign say? Type the room number or name and I’ll find it for you.", sessions: [], steps: [], backend: "app" },
    };
  }
  const input = { message: withContext(message, history), history, image: photo, read, profile: cleanProfile(profile) };
  const p = await programme();
  // A room sign read by OCR can be answered by the app alone if the AI model is down (no GPU, server offline…)
  const offline = (): Answer | null => {
    const sign = read ?? ocrRead;
    if (!sign) return null;
    const plan = planFirst(p, input.profile, message, sign);
    if (!plan.room) return null;
    const n = plan.candidates.length;
    const reply = `That sign is for ${plan.room.name}.${n ? ` Here’s what’s on there${n > 4 ? ", starting with the next sessions" : ""}.` : " Nothing else is scheduled there."}`;
    return { status: 200, body: { reply, sessions: plan.candidates.slice(0, 4), room: { id: plan.room.id, name: plan.room.name }, steps: [], backend: "app" } };
  };
  // "Hi", "thanks", "I'm a bit nervous": a person would just answer, without looking anything up
  if (!image && isSmallTalk(message)) {
    try {
      const out = { ...(await smallTalk(message, history, input.profile)), backend: "app" };
      console.log(`[agent] small talk in ${Math.round((Date.now() - t0) / 1000)} s`);
      return { status: 200, body: out };
    } catch (e) {
      console.error("[agent] small talk:", e instanceof Error ? e.message : e);
      return { status: 503, body: { error: "The agent is not available right now." } };
    }
  }
  // InteRecAgent (the original RecAI agent on the AI server) answers typed questions first; photos stay below
  if (INTEREC_URL && !image) {
    try {
      const raw = await viaInterec(input.message, history, input.profile);
      // Its planner's notes instead of an answer ("Question: … Thought: …") mean the plan wasn't parsed and no tool ran:
      // its sessions are then the unfiltered default list, so the next backend answers instead
      if (/(^|\n)\s*(Question|Thought|Action|Observation)\s*:/i.test(raw.reply)) throw new Error("its planner returned notes, not an answer (no tool ran)");
      const out = { ...raw, reply: humanReply(raw.reply, p) || raw.reply };
      console.log(`[agent] answered by InteRecAgent in ${Math.round((Date.now() - t0) / 1000)} s (${raw.sessions.length} sessions)`);
      return { status: 200, body: out };
    } catch (e) {
      console.error("[agent] InteRecAgent failed, falling back:", e instanceof Error ? e.message : e);
    }
  }
  if (N8N_URL) {
    try {
      const raw = await viaN8n({ ...input, system: agentPrompt(p, input.profile), visionModel: photo ? await visionModel() : undefined });
      const out = { ...raw, reply: humanReply(raw.reply, p) || raw.reply };
      console.log(`[agent] answered via n8n in ${Math.round((Date.now() - t0) / 1000)} s`);
      return { status: 200, body: out };
    } catch (e) {
      console.error("[agent] n8n failed:", e instanceof Error ? e.message : e);
      if (!shouldFallBack(e, !!photo)) return { status: 504, body: { error: "Reading the photo took too long. Try again, or type the room number." } };
    }
  }
  try {
    const out = { ...(await runAgent(input)), backend: "app" };
    console.log(`[agent] answered by the built-in agent in ${Math.round((Date.now() - t0) / 1000)} s`);
    return { status: 200, body: out };
  } catch (e) {
    console.error("[agent]", e instanceof Error ? e.message : e);
    const fallback = offline();
    if (fallback) return fallback;
    return { status: 503, body: { error: image ? "Reading the photo took too long. Try again, or type the room number." : "The agent is not available right now." } };
  }
}
