import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, CODE_MAX_TRIES, CODE_TTL, STEP_UP_COOKIE, STEP_UP_TTL, codeHash, newCode, readSession, safeEqual, signStepUp, signedInBefore, sleep } from "@/lib/admin-auth";
import { findById, updateOrganiser } from "@/lib/organiser-store";
import { codeMail, sendMail } from "@/lib/mailer";

const RESEND_GAP = 30 * 1000; // at most one new code every 30 seconds

/** Email a 6-digit verification code to the signed-in organiser (needed before any change in the dashboard). */
export async function POST(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const account = await findById(s.sub);
  if (!account || !account.verified || signedInBefore(s, account.passwordChangedAt)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });

  const wait = (account.codeSentAt ?? 0) + RESEND_GAP - Date.now();
  if (wait > 0) {
    const retryAfter = Math.ceil(wait / 1000);
    return NextResponse.json({ error: `Wait ${retryAfter} seconds before asking for a new code.`, retryAfter, email: account.email }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
  }

  const code = newCode();
  await updateOrganiser(account.id, () => ({ codeHash: codeHash(account.id, code), codeExp: Date.now() + CODE_TTL, codeTries: 0, codeSentAt: Date.now() }));
  try {
    const via = await sendMail(codeMail(account.email, account.name, code));
    return NextResponse.json({ ok: true, email: account.email, delivery: via, retryAfter: RESEND_GAP / 1000 });
  } catch {
    return NextResponse.json({ error: "Could not send the email. Try again in a moment." }, { status: 502 });
  }
}

/** Check the code. A correct code allows changes for the next 10 minutes. */
export async function PUT(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  let code = "";
  try {
    const body = await request.json();
    code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "") : "";
  } catch {}

  const account = await findById(s.sub);
  if (account && signedInBefore(s, account.passwordChangedAt)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!account?.codeHash || !account.codeExp || account.codeExp < Date.now())
    return NextResponse.json({ error: "This code has expired. Ask for a new one." }, { status: 410 });
  if ((account.codeTries ?? 0) >= CODE_MAX_TRIES)
    return NextResponse.json({ error: "Too many wrong codes. Ask for a new one." }, { status: 429 });

  if (!/^\d{6}$/.test(code) || !safeEqual(codeHash(account.id, code), account.codeHash)) {
    await updateOrganiser(account.id, (o) => ({ codeTries: (o.codeTries ?? 0) + 1 }));
    await sleep(400);
    const left = CODE_MAX_TRIES - (account.codeTries ?? 0) - 1;
    return NextResponse.json({ error: left > 0 ? `That code is not correct. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Ask for a new one." }, { status: 400 });
  }

  // One-time use: clear the code
  await updateOrganiser(account.id, () => ({ codeHash: undefined, codeExp: undefined, codeTries: undefined }));
  const res = NextResponse.json({ ok: true, verifiedUntil: Date.now() + STEP_UP_TTL * 1000 });
  res.cookies.set({ name: STEP_UP_COOKIE, value: signStepUp(account.id), httpOnly: true, secure: process.env.NODE_ENV === "production" && request.nextUrl.protocol === "https:", sameSite: "strict", path: "/", maxAge: STEP_UP_TTL });
  return res;
}
