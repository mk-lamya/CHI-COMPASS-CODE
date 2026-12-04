import { NextResponse, type NextRequest } from "next/server";
import { CODE_MAX_TRIES, VERIFY_TTL, hashPassword, isLocked, newCode, recordFailure, safeEqual, sha256, sleep } from "@/lib/admin-auth";
import { findByEmail, normEmail, updateOrganiser } from "@/lib/organiser-store";
import { resetMail, sendMail } from "@/lib/mailer";
import { isStrong, weakReason } from "@/lib/password-strength";

/**
 * Forgot password, in two steps:
 *   PUT  { email }                   → emails a 6-digit reset code (15 minutes). Same answer whether or not the
 *                                      account exists, so it can't be used to find out who is an organiser.
 *   POST { email, code, password }   → checks the code (5 tries), requires a strong password, saves it.
 * The organiser then signs in with the new password; sessions from before the reset stop working.
 */
const RESEND_GAP = 30 * 1000;
const resetHash = (email: string, code: string) => sha256(`reset:${email}:${code}`);

async function body(request: NextRequest) {
  try {
    const b = await request.json();
    return {
      email: typeof b?.email === "string" ? normEmail(b.email) : "",
      code: typeof b?.code === "string" ? b.code.replace(/\s+/g, "") : "",
      password: typeof b?.password === "string" ? b.password : "",
    };
  } catch {
    return { email: "", code: "", password: "" };
  }
}

export async function PUT(request: NextRequest) {
  const { email } = await body(request);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const generic = (delivery?: string) => NextResponse.json({ ok: true, message: "If an organizer account exists for this email, we sent a reset code.", delivery });
  if (!email || isLocked(`reset:${email}`) || isLocked(`reset-ip:${ip}`)) return generic();
  recordFailure(`reset-ip:${ip}`); // at most 5 requests per 15 minutes from one place
  const account = await findByEmail(email);
  if (!account || !account.verified) {
    await sleep(300);
    return generic();
  }
  if ((account.resetSentAt ?? 0) + RESEND_GAP > Date.now()) return generic();
  recordFailure(`reset:${email}`);
  const code = newCode();
  await updateOrganiser(account.id, () => ({ resetHash: resetHash(account.email, code), resetExp: Date.now() + VERIFY_TTL, resetTries: 0, resetSentAt: Date.now() }));
  try {
    return generic(await sendMail(resetMail(account.email, account.name, code)));
  } catch {
    return generic("failed");
  }
}

export async function POST(request: NextRequest) {
  const { email, code, password } = await body(request);
  const fail = (error: string, status = 400, field?: string) => NextResponse.json({ error, field }, { status });
  if (!email || !/^\d{6}$/.test(code)) return fail("Enter the 6-digit code from the email.", 400, "code");

  const account = await findByEmail(email);
  if (!account?.resetHash || !account.verified) return fail("This code is not valid. Ask for a new one.", 400, "code");
  if (!account.resetExp || account.resetExp < Date.now()) return fail("This code has expired. Ask for a new one.", 410, "code");
  if ((account.resetTries ?? 0) >= CODE_MAX_TRIES) return fail("Too many wrong codes. Ask for a new one.", 429, "code");
  if (!safeEqual(resetHash(account.email, code), account.resetHash)) {
    await updateOrganiser(account.id, (o) => ({ resetTries: (o.resetTries ?? 0) + 1 }));
    await sleep(400);
    const left = CODE_MAX_TRIES - (account.resetTries ?? 0) - 1;
    return fail(left > 0 ? `That code is not correct. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Ask for a new one.", 400, "code");
  }
  if (!isStrong(password, { email: account.email, name: account.name })) return fail(weakReason(password, { email: account.email, name: account.name }), 400, "password");

  const passwordHash = await hashPassword(password);
  const done = await updateOrganiser(account.id, () => ({
    passwordHash,
    passwordChangedAt: Date.now(),
    resetHash: undefined,
    resetExp: undefined,
    resetTries: undefined,
    resetSentAt: undefined,
    // any dashboard code sent before the reset is void too
    codeHash: undefined,
    codeExp: undefined,
    codeTries: undefined,
  }));
  if (!done) return fail("Could not save the new password. Try again.", 500);
  return NextResponse.json({ ok: true, message: "Your password has been changed. Sign in with the new password." });
}
