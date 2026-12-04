import { NextResponse, type NextRequest } from "next/server";
import { cleanProfile, findRoom, planFirst, programme, runTool, TOOL_DEFS } from "@/lib/agent/tools";

/**
 * The agent's tools over HTTP, so an n8n workflow (AI Agent node + HTTP Request tools) can use the same logic.
 * GET  → tool definitions.  POST { name, args, profile?, candidates? } → { summary, data, candidates }.
 * Extra tools: find_room { text } → matching rooms (for a sign read by any OCR or vision step);
 *              plan { message, read? } → the plan-first lookups (room sessions, ranking) the app's own agent does.
 */
export async function GET() {
  return NextResponse.json({ tools: [...TOOL_DEFS, { type: "function", function: { name: "find_room", parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } } }] });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { name?: string; args?: Record<string, unknown>; profile?: unknown; candidates?: number[]; message?: unknown };
  const p = await programme();
  if (body.name === "plan") {
    const read = typeof body.args?.read === "string" && body.args.read ? String(body.args.read).slice(0, 120) : undefined;
    return NextResponse.json(planFirst(p, cleanProfile(body.profile), String(body.args?.message ?? "").slice(0, 1000), read));
  }
  if (body.name === "find_room") return NextResponse.json({ data: findRoom(String(body.args?.text ?? ""), p) });
  const bus = Array.isArray(body.candidates) ? body.candidates.filter(Number.isInteger).slice(0, 300) : [];
  // The attendee's question, so a search keeps to the day and part of the day they named
  const message = typeof body.message === "string" ? body.message.slice(0, 1000) : "";
  return NextResponse.json(runTool(String(body.name ?? ""), body.args ?? {}, p, cleanProfile(body.profile), bus, message));
}
