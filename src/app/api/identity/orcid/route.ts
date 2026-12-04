import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimited } from "@/lib/json-store";
import { deviceHash } from "@/lib/social-server";
import { fingerprint, grant, orcidProofs, type OrcidProof } from "@/lib/identity";
import { authorizeUrl, orcidLogin, orcidsOf, recordHas } from "@/lib/orcid";
import { personName } from "@/lib/people-server";
import { ORCID_COOKIE } from "./cookie";

/**
 * Confirming with ORCID (see lib/orcid.ts).
 * GET ?person= → { login, ids }: is sign-in set up, and the iDs on this person's papers.
 * POST { person, kind: "login", back } → { url } to sign in at orcid.org (then ./callback).
 * POST { person, kind: "record" } → { code } to put on the public record.  PUT { person } → looks for it there.
 */
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const BACK = ["/card", "/start#profile"];
const save = (row: OrcidProof) => orcidProofs.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.exp > Date.now() && !(x.keyHash === row.keyHash && x.kind === row.kind)), row));

export async function GET(request: NextRequest) {
  return NextResponse.json({ login: orcidLogin(), ids: orcidsOf(Number(request.nextUrl.searchParams.get("person"))) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return bad("Missing device key.");
  if (rateLimited(`orcid:${me}`, 20, 3600_000) || rateLimited(`orcid-ip:${clientIp(request.headers)}`, 600, 3600_000)) return bad("Too many tries. Try again in an hour.", 429);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const person = Number(b.person);
  if (!(await personName(person))) return bad("Choose your name from the CHI program first.");
  if (!orcidsOf(person).length) return bad("The program has no ORCID iD for this name. Use a work email instead.", 404);
  if (b.kind === "record") {
    const code = "CHI-" + randomBytes(5).toString("hex").toUpperCase();
    await save({ kind: "record", secret: code, keyHash: me, person, back: "", exp: Date.now() + 2 * 3600_000 });
    return NextResponse.json({ code, ids: orcidsOf(person) }, { status: 201 });
  }
  if (!orcidLogin()) return bad("ORCID sign-in isn’t set up on this server.", 503);
  const state = randomBytes(24).toString("base64url");
  await save({ kind: "login", secret: state, keyHash: me, person, back: BACK.includes(String(b.back)) ? String(b.back) : "/card", exp: Date.now() + 15 * 60_000 });
  const res = NextResponse.json({ url: authorizeUrl(state) }, { status: 201 });
  // Only this browser can finish it: a link sent to someone else can't make them confirm another device
  res.cookies.set(ORCID_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/api/identity/orcid", maxAge: 900 });
  return res;
}

export async function PUT(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return bad("Missing device key.");
  if (rateLimited(`orcid-look:${me}`, 40, 3600_000)) return bad("Too many tries. Try again in an hour.", 429);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const row = (await orcidProofs.read()).find((x) => x.kind === "record" && x.keyHash === me && x.person === Number(b.person) && x.exp > Date.now());
  if (!row) return bad("This code has expired. Get a new one.");
  const name = await personName(row.person);
  if (!name) return bad("Choose your name from the CHI program first.");
  let found = "";
  try {
    for (const id of orcidsOf(row.person)) if (!found && (await recordHas(id, row.secret))) found = id;
  } catch {
    return bad("ORCID can’t be reached right now. Try again in a minute.", 502);
  }
  if (!found) return bad("The code isn’t on your public record yet. Check that it’s visible to everyone, then try again.", 404);
  await grant({ keyHash: me, person: row.person, name, emailHash: await fingerprint("email", "orcid:" + found), domain: "orcid.org" }, "orcid");
  await orcidProofs.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.secret !== row.secret)));
  return NextResponse.json({ person: row.person, name, domain: "orcid.org" });
}
