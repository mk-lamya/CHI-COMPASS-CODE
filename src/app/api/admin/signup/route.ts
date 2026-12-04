import { NextResponse, type NextRequest } from "next/server";
import { VERIFY_TTL, accessCode, clearFailures, hashPassword, isLocked, newCode, otpHash, recordFailure, safeEqual, sleep, validEmail } from "@/lib/admin-auth";
import { EmailTakenError, createOrganiser, normEmail } from "@/lib/organiser-store";
import { confirmationMail, sendMail } from "@/lib/mailer";
import { isStrong, weakReason } from "@/lib/password-strength";

/**
 * Create an organiser account. Only the organising team can do this: it needs the organiser access code
 * (ADMIN_PASSWORD on the server). The account stays inactive until the email address is confirmed.
 * Attendees never sign up.
 */
export async function POST(request: NextRequest) {
  const code = accessCode();
  if (!code) return NextResponse.json({ error: "Organizer sign-up is not configured on this server." }, { status: 503 });

  let name = "";
  let email = "";
  let password = "";
  let given = "";
  try {
    const body = await request.json();
    name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
    email = typeof body?.email === "string" ? normEmail(body.email) : "";
    password = typeof body?.password === "string" ? body.password : "";
    given = typeof body?.accessCode === "string" ? body.accessCode.trim() : "";
  } catch {}

  if (!name) return NextResponse.json({ error: "Enter your name.", field: "name" }, { status: 400 });
  if (!validEmail(email)) return NextResponse.json({ error: "Enter a valid email address.", field: "email" }, { status: 400 });
  if (!isStrong(password, { email, name })) return NextResponse.json({ error: weakReason(password, { email, name }), field: "password" }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `signup:${ip}`;
  if (isLocked(key)) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  if (!safeEqual(given, code)) {
    recordFailure(key);
    await sleep(500);
    return NextResponse.json({ error: "The organizer access code is not correct.", field: "code" }, { status: 403 });
  }
  clearFailures(key);

  const otp = newCode();
  let account;
  try {
    account = await createOrganiser({ name, email, passwordHash: await hashPassword(password), verifyHash: otpHash(email, otp), verifyExp: Date.now() + VERIFY_TTL, verifySentAt: Date.now() });
  } catch (e) {
    if (e instanceof EmailTakenError)
      return NextResponse.json({ error: "An organizer account with this email already exists. Sign in instead.", field: "email" }, { status: 409 });
    return NextResponse.json({ error: "Could not create the account. Try again." }, { status: 500 });
  }

  try {
    const via = await sendMail(confirmationMail(account.email, account.name, otp));
    return NextResponse.json({ ok: true, email: account.email, delivery: via }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: true, email: account.email, delivery: "failed" }, { status: 201 });
  }
}
