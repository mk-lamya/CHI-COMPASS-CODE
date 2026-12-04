"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, LockKeyhole, MailCheck } from "lucide-react";
import { Btn, PageTitle } from "@/components/ui-bits";
import { CooldownNote, useCooldown } from "@/components/cooldown";
import { PasswordChecklist } from "@/components/password-checklist";
import { isStrong } from "@/lib/password-strength";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";
const input = "min-h-11 w-full rounded-lg border-2 bg-background px-3";
const OUTBOX_NOTE = "Email sending is not set up on this server yet, so the message was saved in the server’s outbox (the “outbox” collection in the database).";

/** Organiser sign-in / sign-up. Accounts are for the organising team only; attendees never need one. */
export default function AdminLogin() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const cooldown = useCooldown();
  const [field, setField] = useState("");
  const [busy, setBusy] = useState(false);
  // Email confirmation step (one-time code)
  const [confirmFor, setConfirmFor] = useState("");
  const [otp, setOtp] = useState("");
  const [delivery, setDelivery] = useState("");
  const [info, setInfo] = useState("");
  const [forgot, setForgot] = useState(false);
  const signup = mode === "signup";
  const strong = isStrong(password, { email, name });

  const switchTo = (m: Mode) => {
    setMode(m);
    setError("");
    setField("");
  };

  const openConfirm = (address: string, how?: string) => {
    setConfirmFor(address);
    setOtp("");
    setError("");
    setDelivery(how ?? "");
  };

  const resendCode = async (address = confirmFor) => {
    setInfo("");
    setError("");
    cooldown.start(30); // the server sends at most one code every 30 seconds
    const res = await fetch("/api/admin/verify", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: address }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setDelivery(d?.delivery ?? "");
    setInfo(d?.delivery === "failed" ? "" : (d?.message ?? "If an unconfirmed account exists for this email, we sent a new code."));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setField("");
    setInfo("");
    try {
      const res = await fetch(signup ? "/api/admin/signup" : "/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signup ? { name, email, password, accessCode: code } : { email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && signup) {
        cooldown.start(30); // sign-up just sent the first code
        return openConfirm(data.email ?? email, data.delivery);
      }
      if (res.ok) {
        router.replace("/admin");
        router.refresh();
        return;
      }
      if (data.unconfirmed) {
        // Password was right but the email is not confirmed yet: send a fresh code and ask for it
        openConfirm(email);
        await resendCode(email);
        return;
      }
      setError(data.error ?? (signup ? "Could not create the account." : "Sign-in failed."));
      setField(data.field ?? "");
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const res = await fetch("/api/admin/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: confirmFor, code: otp }) });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        router.replace("/admin?confirmed=1");
        router.refresh();
        return;
      }
      setError(d.error ?? "That code is not correct.");
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const invalid = (f: string) => (field === f || (!field && !!error && f !== "name" && f !== "code") ? true : undefined);
  const describe = (f: string) => (invalid(f) ? "admin-err" : undefined);

  if (forgot)
    return (
      <ForgotPassword
        initialEmail={email}
        onDone={(msg) => {
          setForgot(false);
          setPassword("");
          switchTo("signin");
          setInfo(msg);
        }}
        onCancel={() => setForgot(false)}
      />
    );

  if (confirmFor)
    return (
      <div className="mx-auto max-w-md pt-6">
        <PageTitle title="Check your email" intro="Enter the one-time code to activate your organizer account." icon={MailCheck} />
        <form onSubmit={confirm} noValidate className="space-y-4 rounded-2xl border bg-card p-6">
          {delivery === "failed" ? (
            <p className="font-medium text-destructive">We could not send the email to {confirmFor}. Try Send a new code in a moment.</p>
          ) : (
            <p>
              We sent a 6-digit code to <strong>{confirmFor}</strong>. It expires in 15 minutes.
            </p>
          )}
          {delivery === "outbox" && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{OUTBOX_NOTE}</p>}
          <div>
            <label htmlFor="otp" className="mb-1 block font-bold">
              Confirmation code
            </label>
            <input
              id="otp"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "otp-err" : undefined}
              className={cn(input, "text-2xl tracking-[0.4em] tabular-nums")}
            />
          </div>
          <p id="otp-err" role="alert" className="font-medium text-destructive empty:hidden">
            {error}
          </p>
          <p role="status" className="text-sm empty:hidden">
            {info}
          </p>
          <CooldownNote left={cooldown.left} total={cooldown.total} />
          <Btn type="submit" disabled={busy || otp.length !== 6} className="w-full rounded-full">
            {busy ? "Checking…" : "Confirm account"}
          </Btn>
          <div className="grid gap-2 sm:grid-cols-2">
            <Btn type="button" variant="outline" className="rounded-full whitespace-nowrap" onClick={() => resendCode()} disabled={cooldown.left > 0}>
              Send a new code
              {cooldown.left > 0 && (
                <span aria-hidden className="tabular-nums">
                  ({cooldown.left} s)
                </span>
              )}
            </Btn>
            <Btn
              type="button"
              variant="ghost"
              className="rounded-full"
              onClick={() => {
                setConfirmFor("");
                setError("");
                setInfo("");
                switchTo("signin");
              }}
            >
              Back to sign in
            </Btn>
          </div>
        </form>
      </div>
    );

  return (
    <div className="mx-auto max-w-md pt-6">
      <PageTitle title="Organizers only" intro={signup ? "Create an account for the organizing team." : "Sign in to open the dashboard."} icon={LockKeyhole} />

      <div role="group" aria-label="Account" className="mb-4 grid grid-cols-2 gap-1 rounded-full border-2 p-1">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => switchTo(m)}
            className={cn("min-h-11 rounded-full px-3 font-bold", mode === m ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border bg-card p-6">
        {signup && (
          <div>
            <label htmlFor="org-name" className="mb-1 block font-bold">
              Name
            </label>
            <input id="org-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required aria-invalid={invalid("name")} aria-describedby={describe("name")} className={input} />
          </div>
        )}
        <div>
          <label htmlFor="org-email" className="mb-1 block font-bold">
            Email
          </label>
          <input
            id="org-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            aria-invalid={invalid("email")}
            aria-describedby={describe("email")}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="admin-pw" className="mb-1 block font-bold">
            Password
          </label>
          <div className="flex gap-2">
            <input
              id="admin-pw"
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={signup ? "new-password" : "current-password"}
              required
              aria-invalid={invalid("password")}
              aria-describedby={[signup ? "pw-hint" : "", describe("password") ?? ""].join(" ").trim() || undefined}
              className={cn(input, "flex-1")}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              aria-pressed={show}
              aria-label={show ? "Hide password" : "Show password"}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border-2 hover:bg-muted"
            >
              {show ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
            </button>
          </div>
          {signup && <PasswordChecklist id="pw-hint" password={password} email={email} name={name} />}
        </div>
        {signup && (
          <div>
            <label htmlFor="org-code" className="mb-1 block font-bold">
              Organizer access code
            </label>
            <input
              id="org-code"
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              required
              aria-invalid={invalid("code")}
              aria-describedby={["code-hint", describe("code") ?? ""].join(" ").trim()}
              className={input}
            />
            <p id="code-hint" className="mt-1 text-sm text-muted-foreground">
              Shared privately with the organizing team. Attendees do not need an account.
            </p>
          </div>
        )}
        <p id="admin-err" role="alert" className="font-medium text-destructive empty:hidden">
          {error}
        </p>
        <Btn type="submit" disabled={busy || !email || !password || (signup && (!name || !code || !strong))} className="w-full rounded-full">
          {busy ? (signup ? "Creating account…" : "Checking…") : signup ? "Create account" : "Sign in"}
        </Btn>
        {!signup && (
          <button
            type="button"
            onClick={() => (setForgot(true), setError(""), setInfo(""))}
            className="min-h-11 w-full rounded-full font-bold text-primary underline-offset-4 hover:underline"
          >
            Forgot your password?
          </button>
        )}
        <p role="status" className="text-sm font-medium empty:hidden">
          {info}
        </p>
      </form>
    </div>
  );
}

/**
 * Forgot password: 1) enter your email and we send a 6-digit code; 2) enter the code and a new strong password.
 * The server answers the same way for unknown emails, so this can't be used to find organisers.
 */
function ForgotPassword({ initialEmail, onDone, onCancel }: { initialEmail: string; onDone: (message: string) => void; onCancel: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  const [info, setInfo] = useState("");
  const [delivery, setDelivery] = useState("");
  const cooldown = useCooldown();
  const strong = isStrong(password, { email });

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!email) return;
    setBusy(true);
    setError("");
    setInfo("");
    cooldown.start(30);
    try {
      const res = await fetch("/api/admin/reset", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const d = await res.json().catch(() => ({}));
      setDelivery(d?.delivery ?? "");
      setInfo(d?.message ?? "If an organizer account exists for this email, we sent a reset code.");
      setSent(true);
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setField("");
    try {
      const res = await fetch("/api/admin/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code, password }) });
      const d = await res.json().catch(() => ({}));
      if (res.ok) return onDone(d.message ?? "Your password has been changed. Sign in with the new password.");
      setError(d.error ?? "Could not change the password.");
      setField(d.field ?? "");
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md pt-6">
      <PageTitle
        title="Reset your password"
        intro={sent ? "Enter the code from the email and choose a new password." : "We’ll email you a code to choose a new password."}
        icon={KeyRound}
      />
      {!sent ? (
        <form onSubmit={send} noValidate className="space-y-4 rounded-2xl border bg-card p-6">
          <div>
            <label htmlFor="reset-email" className="mb-1 block font-bold">
              Your organizer email
            </label>
            <input id="reset-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required className={input} />
          </div>
          <p role="alert" className="font-medium text-destructive empty:hidden">
            {error}
          </p>
          <Btn type="submit" disabled={busy || !email} className="w-full rounded-full">
            {busy ? "Sending…" : "Send me a reset code"}
          </Btn>
          <Btn type="button" variant="ghost" className="w-full rounded-full" onClick={onCancel}>
            Back to sign in
          </Btn>
        </form>
      ) : (
        <form onSubmit={save} noValidate className="space-y-4 rounded-2xl border bg-card p-6">
          <p role="status">{delivery === "failed" ? "We could not send the email. Try Send a new code in a moment." : `${info} It expires in 15 minutes.`}</p>
          {delivery === "outbox" && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{OUTBOX_NOTE}</p>}
          <div>
            <label htmlFor="reset-code" className="mb-1 block font-bold">
              Reset code
            </label>
            <input
              id="reset-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              aria-invalid={field === "code" ? true : undefined}
              aria-describedby={field === "code" ? "reset-err" : undefined}
              className={cn(input, "text-2xl tracking-[0.4em] tabular-nums")}
            />
          </div>
          <div>
            <label htmlFor="reset-pw" className="mb-1 block font-bold">
              New password
            </label>
            <div className="flex gap-2">
              <input
                id="reset-pw"
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                aria-invalid={field === "password" ? true : undefined}
                aria-describedby={["reset-rules", field === "password" ? "reset-err" : ""].join(" ").trim()}
                className={cn(input, "flex-1")}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-pressed={show}
                aria-label={show ? "Hide password" : "Show password"}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border-2 hover:bg-muted"
              >
                {show ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
              </button>
            </div>
            <PasswordChecklist id="reset-rules" password={password} email={email} />
          </div>
          <p id="reset-err" role="alert" className="font-medium text-destructive empty:hidden">
            {error}
          </p>
          <CooldownNote left={cooldown.left} total={cooldown.total} />
          <Btn type="submit" disabled={busy || code.length !== 6 || !strong} className="w-full rounded-full">
            {busy ? "Saving…" : "Save new password"}
          </Btn>
          <div className="grid gap-2 sm:grid-cols-2">
            <Btn type="button" variant="outline" className="rounded-full whitespace-nowrap" onClick={() => send()} disabled={cooldown.left > 0}>
              Send a new code
              {cooldown.left > 0 && (
                <span aria-hidden className="tabular-nums">
                  ({cooldown.left} s)
                </span>
              )}
            </Btn>
            <Btn type="button" variant="ghost" className="rounded-full" onClick={onCancel}>
              Back to sign in
            </Btn>
          </div>
        </form>
      )}
    </div>
  );
}
