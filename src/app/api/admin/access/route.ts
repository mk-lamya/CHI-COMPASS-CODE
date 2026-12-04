import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, isChair, readSession } from "@/lib/admin-auth";
import { accessTotals } from "@/lib/access-server";

/** The conference chair only: anonymous totals of the access needs attendees chose to share. */
export async function GET(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!isChair(s.email)) return NextResponse.json({ error: "Only the conference chair can see access needs." }, { status: 403 });
  return NextResponse.json(await accessTotals(), { headers: { "Cache-Control": "no-store" } });
}
