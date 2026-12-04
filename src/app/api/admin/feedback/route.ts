import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, readSession } from "@/lib/admin-auth";
import { feedbackStore } from "@/lib/server-stores";

/** Organisers only: all anonymous feedback (aggregated in the dashboard). Device-key hashes are never sent. */
export async function GET(request: NextRequest) {
  if (!readSession(request.cookies.get(ADMIN_COOKIE)?.value)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const list = (await feedbackStore.read()).map(({ keyHash, ...f }) => f);
  return NextResponse.json(list, { headers: { "Cache-Control": "no-store" } });
}
