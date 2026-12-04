import { NextResponse, type NextRequest } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { buildIcs } from "@/lib/ics";
import { index } from "@/lib/programme-index";
import type { Programme, Room, Session } from "@/lib/types";

/**
 * Calendar feed for chosen sessions: /api/calendar?ids=12,34&name=My%20CHI%20plan
 * Calendar apps read it directly (Google "Add by URL", Outlook "Add from web", Apple via webcal://), so attendees
 * never download a file. Only public programme data is used; the session numbers in the link are the whole request.
 */
let cache: Promise<{ sessionById: Map<number, Session>; roomById: Map<number, Room> }> | null = null;
const load = () =>
  (cache ??= fs.readFile(/*turbopackIgnore: true*/ path.join(process.cwd(), "public", "data", "programme.json"), "utf8").then((t) => {
    const { sessionById, roomById } = index(JSON.parse(t) as Programme);
    return { sessionById, roomById };
  }));

export async function GET(request: NextRequest) {
  const ids = (request.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .map((x) => Number(x))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 300);
  if (!ids.length) return NextResponse.json({ error: "Add session ids, e.g. ?ids=123,456" }, { status: 400 });
  const name = (request.nextUrl.searchParams.get("name") ?? "CHI Compass").replace(/[^\p{L}\p{N} .,'&()-]/gu, "").slice(0, 60) || "CHI Compass";
  const ics = buildIcs(ids, await load(), name);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="chi-compass.ics"',
      "Cache-Control": "public, max-age=300",
    },
  });
}
