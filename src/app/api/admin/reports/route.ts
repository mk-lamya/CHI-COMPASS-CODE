import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, STEP_UP_COOKIE, readSession, readStepUp } from "@/lib/admin-auth";
import { reportStore } from "@/lib/server-stores";
import { ISSUE_KINDS, type IssueReport, type ReportStatus } from "@/lib/issues";
import { pushToDevice } from "@/lib/push";

/** Organisers never see the reporting device's key, not even hashed. */
const view = (list: IssueReport[]) => list.map(({ keyHash, ...r }) => (void keyHash, r));

/** Organisers only: room problems reported by attendees. */
export async function GET(request: NextRequest) {
  if (!readSession(request.cookies.get(ADMIN_COOKIE)?.value)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  return NextResponse.json(view(await reportStore.read()), { headers: { "Cache-Control": "no-store" } });
}

/** Mark a report acknowledged or resolved (a change, so it needs the emailed code too). */
export async function PATCH(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!readStepUp(request.cookies.get(STEP_UP_COOKIE)?.value, s.sub))
    return NextResponse.json({ error: "Confirm this change with the code sent to your email.", stepUp: true }, { status: 403 });
  let id = "";
  let status = "";
  try {
    const b = await request.json();
    id = typeof b?.id === "string" ? b.id : "";
    status = typeof b?.status === "string" ? b.status : "";
  } catch {}
  if (!id || !["open", "acknowledged", "resolved"].includes(status)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  let changed: IssueReport | null = null;
  const list = await reportStore.update((all) => {
    const r = all.find((x) => x.id === id);
    if (r) {
      if (r.status !== status) changed = r;
      r.status = status as ReportStatus;
      r.updatedAt = Date.now();
    }
    return all;
  });
  // Tell the attendee who reported it (if their device has notifications on); a failure never blocks the change
  const c = changed as IssueReport | null;
  if (c?.keyHash && status !== "open")
    void pushToDevice(c.keyHash, {
      title: status === "resolved" ? "Solved: your report" : "We’re on it: your report",
      body: `${c.room}: ${(ISSUE_KINDS[c.kind] ?? c.kind).toLowerCase()}. ${status === "resolved" ? "The organizers marked it as solved. Thank you!" : "The organizers have seen it and are working on it."}`,
      tag: `report:${c.id}`,
      url: "/report",
    }).catch(() => {});
  return NextResponse.json(view(list));
}
