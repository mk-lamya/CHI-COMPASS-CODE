import { randomInt } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { clean, clientIp, rateLimited } from "@/lib/json-store";
import { deviceHash } from "@/lib/social-server";
import { fingerprint, grant, identities, identityCodes, identityOf, listedEmails, orcidProofs, takenBy } from "@/lib/identity";
import { addressHasName, atDomain, domainsFor } from "@/lib/identity-rules";
import { normName } from "@/lib/people-search";
import { institutionsOf, personName } from "@/lib/people-server";
import { identityMail, sendMail } from "@/lib/mailer";
import { safeEqual } from "@/lib/admin-auth";

/**
 * Confirming with an email that someone is an author (see lib/identity.ts; ORCID is in ./orcid).
 * GET → this device's confirmed person, or null.
 * POST { person, email } → emails a 6-digit code, if the address can prove it.  PUT { code } → confirms it.
 * DELETE → gives the name up on this device.
 */
const TTL = 10 * 60 * 1000, WAIT = 60 * 1000, TRIES = 5;
const noKey = () => NextResponse.json({ error: "Missing device key." }, { status: 400 });
const pub = (x: { person: number; name: string; domain: string } | null) => NextResponse.json(x ? { person: x.person, name: x.name, domain: x.domain } : null, { headers: { "Cache-Control": "no-store" } });
const TAKEN = "This name is already confirmed with another email address. Use that address, or ORCID.";

export async function GET(request: NextRequest) {
  return pub(await identityOf(deviceHash(request)));
}

export async function POST(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return noKey();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const email = clean(b.email, 120).toLowerCase();
  const person = Number(b.person);
  const name = await personName(person);
  if (!name) return NextResponse.json({ error: "Choose your name from the CHI program first." }, { status: 400 });
  if (!/^[^\s@<>",;:]+@([a-z0-9-]+\.)+[a-z]{2,}$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const emailHash = await fingerprint("email", email);
  // Nobody can be flooded with codes: per device, per address, and (shared Wi-Fi allowed for) per network
  if (rateLimited(`id-dev:${me}`, 12, 3600_000) || rateLimited(`id-mail:${emailHash}`, 4, 3600_000) || rateLimited(`id-ip:${clientIp(request.headers)}`, 400, 3600_000))
    return NextResponse.json({ error: "Too many codes. Try again in an hour." }, { status: 429 });
  // Only an address that points to this author gets a code
  const listed = (await listedEmails.read()).filter((x) => x.name === normName(name));
  const onList = listed.some((x) => x.emailHash === emailHash);
  if (listed.length && !onList) return NextResponse.json({ error: "The organizers have another email address for this name. Use the one you registered for CHI with, or ORCID." }, { status: 403 });
  if (!onList && !(atDomain(email, domainsFor(await institutionsOf(person))) && addressHasName(email, name)))
    return NextResponse.json({ error: `This address doesn’t show that you are ${name}: it has to be at your institution in the program and contain your name. Use ORCID instead.`, use: "orcid" }, { status: 422 });
  if (takenBy(await identities.read(), person, emailHash) && !onList) return NextResponse.json({ error: TAKEN }, { status: 409 });
  const last = (await identityCodes.read()).find((x) => x.keyHash === me);
  if (last && Date.now() - last.sentAt < WAIT) return NextResponse.json({ error: `Wait ${Math.ceil((WAIT - (Date.now() - last.sentAt)) / 1000)} seconds before asking for another code.` }, { status: 429 });

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  let mailed: "sent" | "outbox";
  try {
    mailed = await sendMail(identityMail(email, name, code));
  } catch {
    return NextResponse.json({ error: "The email could not be sent. Check the address and try again." }, { status: 502 });
  }
  const row = { how: onList ? ("list" as const) : ("work" as const), keyHash: me, person, emailHash, domain: email.split("@")[1], codeHash: await fingerprint("code", `${me}:${code}`), exp: Date.now() + TTL, tries: 0, sentAt: Date.now() };
  await identityCodes.update((list) => {
    const keep = list.filter((x) => x.keyHash !== me && x.exp > Date.now());
    list.splice(0, list.length, ...keep, row);
  });
  // mailed is "outbox" when this server has no email set up: the page says so instead of promising a code
  return NextResponse.json({ ok: true, mailed }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return noKey();
  if (rateLimited(`id-try:${me}`, 30, 3600_000)) return NextResponse.json({ error: "Too many tries. Try again in an hour." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const given = await fingerprint("code", `${me}:${clean(b.code, 10)}`);
  // Counted inside one step, so parallel guesses can't get extra tries
  const res = await identityCodes.update((list) => {
    const i = list.findIndex((x) => x.keyHash === me);
    if (i < 0 || list[i].exp < Date.now() || list[i].tries >= TRIES) {
      if (i >= 0) list.splice(i, 1);
      return { error: "This code has expired. Ask for a new one." };
    }
    list[i].tries++;
    if (!safeEqual(list[i].codeHash, given)) return { error: "That code isn’t right. Check the email and try again." };
    return { row: list.splice(i, 1)[0] };
  });
  if (!res.row) return NextResponse.json({ error: res.error }, { status: 400 });
  const { row } = res;
  const name = await personName(row.person);
  if (!name || !row.how) return NextResponse.json({ error: "Choose your name from the CHI program first." }, { status: 400 });
  if (!(await grant({ keyHash: me, person: row.person, name, emailHash: row.emailHash, domain: row.domain }, row.how))) return NextResponse.json({ error: TAKEN }, { status: 409 });
  return pub({ person: row.person, name, domain: row.domain });
}

export async function DELETE(request: NextRequest) {
  const me = deviceHash(request);
  if (!me) return noKey();
  await identities.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.keyHash !== me)));
  await identityCodes.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.keyHash !== me)));
  await orcidProofs.update((list) => void list.splice(0, list.length, ...list.filter((x) => x.keyHash !== me)));
  return pub(null);
}
