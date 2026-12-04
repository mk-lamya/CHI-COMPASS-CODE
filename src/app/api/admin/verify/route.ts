import { NextResponse, type NextRequest } from "next/server";
import { CODE_MAX_TRIES, VERIFY_TTL, isLocked, newCode, otpHash, recordFailure, safeEqual, sessionCookie, signSession, sleep } from "@/lib/admin-auth";
import { findByEmail, normEmail, updateOrganiser } from "@/lib/organiser-store";
import { confirmationMail, sendMail } from "@/lib/mailer";

const RESEND_GAP = 30 * 1000;

async function body(request: NextRequest) {
  try {
    const b = await request.json();
    return { email: typeof b?.email === "string" ? normEmail(b.email) : "", code: typeof b?.code === "string" ? b.code.replace(/\s+/g, "") : "" };
  } catch {
    return { email: "", code: "" };
  }
}

/** Confirm a new organiser account with the one-time code (OTP) emailed at sign-up. Signs the organiser in. */
export async function POST(request: NextRequest) {
  const { email, code } = await body(request);
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!email || !/^\d{6}$/.test(code)) return fail("Enter the 6-digit code from the email.");

  const account = await findByEmail(email);
  if (!account || account.verified || !account.verifyHash) return fail("This code is not valid. Ask for a new one.");
  if (!account.verifyExp || account.verifyExp < Date.now()) return fail("This code has expired. Ask for a new one.", 410);
  if ((account.verifyTries ?? 0) >= CODE_MAX_TRIES) return fail("Too many wrong codes. Ask for a new one.", 429);

  if (!safeEqual(otpHash(account.email, code), account.verifyHash)) {
    await updateOrganiser(account.id, (o) => ({ verifyTries: (o.verifyTries ?? 0) + 1 }));
    await sleep(400);
    const left = CODE_MAX_TRIES - (account.verifyTries ?? 0) - 1;
    return fail(left > 0 ? `That code is not correct. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Ask for a new one.");
  }

  const done = await updateOrganiser(account.id, () => ({ verified: true, verifyHash: undefined, verifyExp: undefined, verifyTries: undefined, verifySentAt: undefined }));
  if (!done) return fail("Could not confirm the account. Try again.", 500);
  const res = NextResponse.json({ ok: true, name: done.name });
  res.cookies.set(sessionCookie(signSession({ sub: done.id, email: done.email, name: done.name }), request.nextUrl.protocol === "https:"));
  return res;
}

/** Send a new confirmation code. Always answers the same way, so it can't be used to discover accounts. */
export async function PUT(request: NextRequest) {
  const { email } = await body(request);
  const key = `resend:${email}`;
  const generic = (delivery?: string) => NextResponse.json({ ok: true, message: "If an unconfirmed account exists for this email, we sent a new code.", delivery });
  if (!email || isLocked(key)) return generic();

  const account = await findByEmail(email);
  if (!account || account.verified) return generic();
  if ((account.verifySentAt ?? 0) + RESEND_GAP > Date.now()) return generic();
  recordFailure(key); // counts resends: at most 5 per 15 minutes

  const otp = newCode();
  await updateOrganiser(account.id, () => ({ verifyHash: otpHash(account.email, otp), verifyExp: Date.now() + VERIFY_TTL, verifyTries: 0, verifySentAt: Date.now() }));
  try {
    return generic(await sendMail(confirmationMail(account.email, account.name, otp)));
  } catch {
    return generic("failed");
  }
}
