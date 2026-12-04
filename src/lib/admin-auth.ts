import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/**
 * Server-only helpers for organiser accounts (email + password).
 * - ADMIN_PASSWORD is the organiser access code: it is required to CREATE an account, so only the organising team can sign up.
 * - SESSION_SECRET (optional) signs session cookies; if unset, a secret is derived from ADMIN_PASSWORD.
 * Attendees never have accounts.
 */
export const ADMIN_COOKIE = "chi_admin";
export const ADMIN_MAX_AGE = 8 * 60 * 60; // 8 hours

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export const accessCode = () => process.env.ADMIN_PASSWORD?.trim() || null;

function secret() {
  const own = process.env.SESSION_SECRET?.trim();
  if (own) return own;
  const code = accessCode();
  return code ? createHmac("sha256", code).update("chi-compass-session-secret-v2").digest("hex") : null;
}

/** Constant-time comparison so response timing doesn't leak how much of a value matched. */
export function safeEqual(a: string, b: string) {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
}

/* ---------- Passwords (scrypt, random salt per account) ---------- */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const key = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64"), 64);
  const want = Buffer.from(hash, "base64");
  return want.length === key.length && timingSafeEqual(key, want);
}

/** A fixed hash used when an email is unknown, so "no such account" takes as long as "wrong password". */
export const DUMMY_HASH = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

/* ---------- Sessions (HMAC-signed, stateless) ---------- */
export type Session = { sub: string; email: string; name: string; exp: number };

export function signSession(s: Omit<Session, "exp">) {
  const sec = secret();
  if (!sec) throw new Error("Organizer sign-in is not configured on this server.");
  const body = Buffer.from(JSON.stringify({ ...s, exp: Math.floor(Date.now() / 1000) + ADMIN_MAX_AGE })).toString("base64url");
  const mac = createHmac("sha256", sec).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function readSession(token: string | undefined): Session | null {
  const sec = secret();
  if (!sec || !token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  if (!safeEqual(mac, createHmac("sha256", sec).update(body).digest("base64url"))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
    if (typeof s.exp !== "number" || s.exp < Date.now() / 1000 || typeof s.email !== "string") return null;
    return s;
  } catch {
    return null;
  }
}

/** True if this session was signed in before the password was last changed (so it should no longer work). */
export const signedInBefore = (s: Session, changedAt: number | undefined) => !!changedAt && (s.exp - ADMIN_MAX_AGE) * 1000 < changedAt;

export const isValidSession = (cookie: string | undefined) => !!readSession(cookie);

export function sessionCookie(token: string, https: boolean) {
  return { name: ADMIN_COOKIE, value: token, httpOnly: true, secure: process.env.NODE_ENV === "production" && https, sameSite: "strict" as const, path: "/", maxAge: ADMIN_MAX_AGE };
}

/* ---------- Brute-force protection (in memory, per server instance) ---------- */
const attempts = new Map<string, { n: number; until: number }>();
const WINDOW = 15 * 60 * 1000;
const LIMIT = 5;

export function isLocked(key: string) {
  const a = attempts.get(key);
  return !!a && a.until > Date.now() && a.n >= LIMIT;
}
export function recordFailure(key: string) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.until < now) attempts.set(key, { n: 1, until: now + WINDOW });
  else a.n++;
}
export const clearFailures = (key: string) => attempts.delete(key);

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- Email confirmation and verification codes ---------- */
export const VERIFY_TTL = 15 * 60 * 1000; // email confirmation code (OTP): 15 minutes
export const CODE_TTL = 10 * 60 * 1000; // emailed code: 10 minutes
export const CODE_MAX_TRIES = 5;
export const STEP_UP_TTL = 10 * 60; // after a correct code, changes are allowed for 10 minutes (seconds)
export const STEP_UP_COOKIE = "chi_admin_verified";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const codeHash = (accountId: string, code: string) => sha256(`${accountId}:${code}`);
export const otpHash = (email: string, code: string) => sha256(`confirm:${email}:${code}`);

/** Short-lived proof that this organiser just entered a correct emailed code. */
export function signStepUp(sub: string) {
  const sec = secret();
  if (!sec) throw new Error("Organizer sign-in is not configured on this server.");
  const body = Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + STEP_UP_TTL })).toString("base64url");
  return `${body}.${createHmac("sha256", sec).update(`step-up:${body}`).digest("base64url")}`;
}

/** Seconds-since-epoch until which changes are allowed, or 0. */
export function readStepUp(token: string | undefined, sub: string) {
  const sec = secret();
  if (!sec || !token) return 0;
  const [body, mac] = token.split(".");
  if (!body || !mac || !safeEqual(mac, createHmac("sha256", sec).update(`step-up:${body}`).digest("base64url"))) return 0;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { sub: string; exp: number };
    return s.sub === sub && s.exp > Date.now() / 1000 ? s.exp : 0;
  } catch {
    return 0;
  }
}

export const validEmail = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);

/** The conference chair (supervisor): the organiser account whose email is CHAIR_EMAIL. Only the chair sees and changes App controls. */
export const isChair = (email: string) => {
  // One address, or several separated by commas
  const chairs = (process.env.CHAIR_EMAIL ?? "").split(",").map((c) => c.trim().toLowerCase()).filter(Boolean);
  return chairs.includes(email.trim().toLowerCase());
};
