import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { reportStore } from "@/lib/server-stores";
import { ISSUE_KINDS, type IssueReport, type MyReport } from "@/lib/issues";
import { deviceHash } from "@/lib/social-server";
import { featureEnabled } from "@/lib/settings-store";
import { findAllOrganisers } from "@/lib/organiser-store";
import { reportMail, sendMail } from "@/lib/mailer";

/**
 * Room problems reported by attendees. Organisers are emailed at once and never see who reported it.
 * GET → this device's own reports and their status.
 */
export async function GET(request: NextRequest) {
  const me = deviceHash(request);
  const mine: MyReport[] = !me ? [] : (await reportStore.read()).filter((r) => r.keyHash === me).slice(0, 20).map(({ id, room, kind, at, status, updatedAt }) => ({ id, room, kind, at, status, updatedAt }));
  return NextResponse.json(mine, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!(await featureEnabled("reportIssue"))) return NextResponse.json({ error: "Reporting is not open." }, { status: 404 });
  if (rateLimited(`report:${clientIp(request.headers)}`, 6, 30 * 60 * 1000)) return NextResponse.json({ error: "Too many reports. Try again in a few minutes." }, { status: 429 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const room = clean(b.room, 80);
  const kind = typeof b.kind === "string" && b.kind in ISSUE_KINDS ? b.kind : "";
  if (!room || !kind) return NextResponse.json({ error: "Choose the room and what is wrong." }, { status: 400 });
  const report: IssueReport = { id: randomUUID(), room, kind, details: clean(b.details, 500), at: Date.now(), status: "open", updatedAt: Date.now(), keyHash: deviceHash(request) ?? undefined };
  await reportStore.update((list) => {
    list.unshift(report);
    list.splice(500);
  });

  // Tell the organising team straight away (failures don't block the attendee)
  const organisers = (await findAllOrganisers()).filter((o) => o.verified);
  await Promise.allSettled(organisers.map((o) => sendMail(reportMail(o.email, { room, problem: ISSUE_KINDS[kind], details: report.details, at: report.at }))));
  return NextResponse.json({ ok: true, id: report.id }, { status: 201 });
}
