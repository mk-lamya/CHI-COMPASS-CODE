import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, STEP_UP_COOKIE, isChair, readSession, readStepUp } from "@/lib/admin-auth";
import { BadChange, applyChange } from "@/lib/settings-store";
import { pushToAll } from "@/lib/push";
import { ANNOUNCEMENT_MS } from "@/lib/shared-settings";
import type { SettingsChange } from "@/lib/shared-settings";

/**
 * Organiser change that applies to every attendee. Needs a signed-in organiser AND a code
 * confirmed by email in the last 10 minutes (enforced here, not only in the dashboard).
 */
export async function PUT(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!readStepUp(request.cookies.get(STEP_UP_COOKIE)?.value, s.sub))
    return NextResponse.json({ error: "Confirm this change with the code sent to your email.", stepUp: true }, { status: 403 });

  let change: SettingsChange;
  try {
    change = (await request.json()) as SettingsChange;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  // Announcements are for the whole team; everything else is App controls, for the conference chair only
  const teamChange = !!change && ("announce" in change || "removeAnnouncement" in change || "clearAnnouncements" in change);
  if (!teamChange && !isChair(s.email)) return NextResponse.json({ error: "Only the conference chair can change App controls." }, { status: 403 });
  try {
    const next = await applyChange(change);
    // A new announcement also goes to every device that turned on notifications (even with the app closed)
    let pushed: { sent: number; devices: number } | undefined;
    if ("announce" in change && next.announcements[0]) {
      const a = next.announcements[0];
      pushed = await pushToAll({ title: a.level === "urgent" ? "Urgent: CHI organizers" : "CHI organizers", body: a.text, tag: a.id, url: "/", urgent: a.level === "urgent", expires: a.at + ANNOUNCEMENT_MS }).catch(() => undefined);
    }
    return NextResponse.json(pushed ? { ...next, pushed } : next, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof BadChange) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: "Could not save the change. Try again." }, { status: 500 });
  }
}
