import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, DUMMY_HASH, STEP_UP_COOKIE, clearFailures, isChair, isLocked, readSession, readStepUp, recordFailure, sessionCookie, signSession, signedInBefore, sleep, verifyPassword } from "@/lib/admin-auth";
import { findByEmail, findById, normEmail } from "@/lib/organiser-store";

/** Who is signed in (organisers only). */
export async function GET(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const account = await findById(s.sub);
  if (!account || signedInBefore(s, account.passwordChangedAt)) return NextResponse.json({ error: "Your password was changed. Sign in again." }, { status: 401 });
  const verifiedUntil = readStepUp(request.cookies.get(STEP_UP_COOKIE)?.value, s.sub);
  return NextResponse.json({ email: s.email, name: s.name, verifiedUntil: verifiedUntil * 1000, chair: isChair(account.email), status: account.status ?? "available" }, { headers: { "Cache-Control": "no-store" } });
}

/** Sign in with email + password. */
export async function POST(request: NextRequest) {
  let email = "";
  let password = "";
  try {
    const body = await request.json();
    email = typeof body?.email === "string" ? normEmail(body.email) : "";
    password = typeof body?.password === "string" ? body.password : "";
  } catch {}
  if (!email || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });

  const key = `signin:${email}`;
  if (isLocked(key)) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const account = await findByEmail(email);
  // Always run the hash check, so an unknown email takes as long as a wrong password
  const ok = await verifyPassword(password, account?.passwordHash ?? DUMMY_HASH);
  if (!account || !ok) {
    recordFailure(key);
    await sleep(500);
    return NextResponse.json({ error: "Email or password is not correct." }, { status: 401 });
  }
  clearFailures(key);
  if (!account.verified)
    return NextResponse.json({ error: "Confirm your email first. Open the link we sent to your inbox.", field: "confirm", unconfirmed: true }, { status: 403 });

  try {
    const res = NextResponse.json({ ok: true, name: account.name });
    res.cookies.set(sessionCookie(signSession({ sub: account.id, email: account.email, name: account.name }), request.nextUrl.protocol === "https:"));
    return res;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 503 });
  }
}

/** Sign out. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
  res.cookies.set(STEP_UP_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}
