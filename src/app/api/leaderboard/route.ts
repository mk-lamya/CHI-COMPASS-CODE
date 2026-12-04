import { NextResponse, type NextRequest } from "next/server";
import { mayUseName } from "@/lib/identity";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { award, deviceHash, featureOn, isPreview, players, scoreOf, sessionPoints, type Player } from "@/lib/social-server";
import type { EnergyLevel } from "@/lib/energy";
import { programme } from "@/lib/agent/tools";
import type { ActivityType, LeaderBoard } from "@/lib/social";

/**
 * Energy leaderboard: every attendee with points is on it, shown by their card name (or "Attendee XXXX").
 * GET ?scope=all|YYYY-MM-DD → the board (whole conference or one day) and this device's own score, day by day.
 * POST { action: "profile", name, energy } (keeps the name and energy level up to date) | { action: "checkin", sessionId, energy, scope }
 */
const off = () => NextResponse.json({ error: "The leaderboard is not open." }, { status: 404 });
const level = (v: unknown): EnergyLevel => (v === "low" || v === "high" ? v : "medium");
/** Card name, or a stable anonymous label for people who haven't added one. */
const displayName = (pl: Player) => pl.name || `Attendee ${pl.keyHash.slice(0, 4).toUpperCase()}`;

async function board(me: string | null, scope: string): Promise<LeaderBoard> {
  const { days } = await programme();
  if (!days.includes(scope)) scope = "all";
  const list = await players.read();
  const scored = list.map((pl) => ({ pl, s: scoreOf(pl, days) }));
  const value = (x: (typeof scored)[number]) => (scope === "all" ? x.s.total : (x.s.days.find((d) => d.day === scope)?.total ?? 0));
  const ranked = scored.filter((x) => value(x) > 0).sort((a, b) => value(b) - value(a));
  const top = (x: (typeof scored)[number]) => {
    const e = Object.entries(x.s.byType).sort((a, b) => b[1] - a[1])[0];
    return (e?.[0] as ActivityType) ?? null;
  };
  // Ties share a rank
  let lastV = -1, lastR = 0;
  const rows = ranked.map((x, i) => {
    const v = value(x);
    if (v !== lastV) {
      lastR = i + 1;
      lastV = v;
    }
    return { rank: lastR, name: displayName(x.pl), points: v, me: x.pl.keyHash === me, paced: x.s.paced, top: top(x) };
  });
  const mine = me ? scored.find((x) => x.pl.keyHash === me) : undefined;
  return {
    scope,
    rows: rows.filter((r, i) => i < 25 || r.me),
    me: mine
      ? { joined: true, name: displayName(mine.pl), rank: rows.find((r) => r.me)?.rank ?? null, points: mine.s.total, budget: mine.s.budget, days: mine.s.days, other: mine.s.other, byType: mine.s.byType, paced: mine.s.paced, checkedIn: mine.pl.activity.filter((a) => a.type === "checkin").map((a) => Number(a.ref.slice(1))) }
      : null,
    players: ranked.length,
    preview: await isPreview(),
  };
}

export async function GET(request: NextRequest) {
  if (!(await featureOn("leaderboard"))) return off();
  return NextResponse.json(await board(deviceHash(request), request.nextUrl.searchParams.get("scope") ?? "all"), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!(await featureOn("leaderboard"))) return off();
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`lb:${clientIp(request.headers)}`, 60, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.action === "profile") {
    const typed = clean(b.name, 60), name = (await mayUseName(me, typed)) ? typed : "";
    await players.update((list) => {
      let pl = list.find((x) => x.keyHash === me);
      if (!pl) list.push((pl = { keyHash: me, name: "", joined: true, energy: "medium", activity: [] }));
      pl.joined = true;
      pl.name = name;
      pl.energy = level(b.energy);
    });
  } else if (b.action === "checkin") {
    const sp = await sessionPoints(Number(b.sessionId));
    if (!sp) return NextResponse.json({ error: "That session can't be checked in to." }, { status: 400 });
    const now = Date.now();
    if (!(await isPreview(now)) && (now < sp.s.st - 15 * 60000 || now > sp.s.en + 10 * 60000))
      return NextResponse.json({ error: "Check in while the session is on (from 15 minutes before it starts)." }, { status: 400 });
    await players.update((list) => {
      const pl = list.find((x) => x.keyHash === me);
      if (pl) pl.energy = level(b.energy);
    });
    const added = await award(me, "checkin", `s${sp.s.id}`, sp.points, sp.day);
    if (!added) return NextResponse.json({ error: "You already checked in to this session." }, { status: 409 });
  } else return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  return NextResponse.json(await board(me, clean(b.scope, 10)));
}
