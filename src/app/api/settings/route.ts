import { NextResponse } from "next/server";
import { readSettings } from "@/lib/settings-store";

/** Public: the settings organisers apply to every attendee (layout, countdown, palettes, announcements). */
export async function GET() {
  const s = await readSettings();
  return NextResponse.json(s, { headers: { "Cache-Control": "no-store" } });
}
