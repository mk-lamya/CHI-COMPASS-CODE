import { NextResponse, type NextRequest } from "next/server";
import { identityOf } from "@/lib/identity";
import { isChiName } from "@/lib/people-server";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { chatAccess, chatCutoff, chatMessages, chatProfiles, deviceHash, featureOn, meetProfiles, meetRequests, outingHash } from "@/lib/social-server";
import type { ChatPerson } from "@/lib/social";

/**
 * A chat partner's profile. GET ?t=<thread>&m=<message id> → who wrote that message; GET ?t=dm:… → the other person.
 * Only for people who can open that chat, and never for someone who wrote anonymously or in a closed private chat.
 */
export async function GET(request: NextRequest) {
  if (!(await featureOn("chat"))) return NextResponse.json({ error: "Chats are not open." }, { status: 404 });
  const me = deviceHash(request);
  if (!me) return NextResponse.json({ error: "Missing device key." }, { status: 400 });
  if (rateLimited(`chat-profile:${clientIp(request.headers)}`, 120, 60 * 1000)) return NextResponse.json({ error: "Too many requests. Wait a moment." }, { status: 429 });
  const t = clean(request.nextUrl.searchParams.get("t"), 80), id = clean(request.nextUrl.searchParams.get("m"), 60);
  const a = await chatAccess(t, me, outingHash(request));
  if (!a || a.blocked) return NextResponse.json({ error: "You can’t open this profile." }, { status: 403 });

  let who: string | null = null, name = "";
  if (id) {
    const cut = await chatCutoff();
    const msg = (await chatMessages.read()).find((x) => x.id === id && x.threadId === t && !x.hidden && x.at >= cut);
    if (msg && msg.name !== "Anonymous") [who, name] = [msg.keyHash, msg.name];
  } else if (a.kind === "dm") [who, name] = [a.members.find((x) => x !== me) ?? null, a.title];
  if (!who) return NextResponse.json({ error: "This profile isn’t available." }, { status: 404 });

  const pr = (await chatProfiles.read()).find((x) => x.keyHash === who && x.name !== "Anonymous");
  const meet = (await meetProfiles.read()).find((x) => x.keyHash === who);
  // Before they have written: what their meeting request or meeting profile already showed
  const req = a.kind === "dm" ? (await meetRequests.read()).find((x) => `dm:${x.id}` === t && x.fromHash === who) : undefined;
  const shown = a.kind === "dm" && !id && pr ? pr.name : name;
  // Program details are shown only for a confirmed name
  const idn = await identityOf(who);
  const known = idn?.name === shown ? idn : null;
  const out: ChatPerson = {
    name: shown,
    person: known?.person ?? null,
    domain: known?.domain ?? null,
    guest: !(await isChiName(shown)),
    gender: pr?.gender ?? "unspecified",
    line: pr?.line || req?.fromLine || (a.kind === "dm" ? meet?.line : "") || "",
    topics: pr?.topics ?? [],
    connect: pr?.connect ?? [],
    mine: who === me,
    meetId: who !== me && meet?.open.length ? meet.id : null,
  };
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
