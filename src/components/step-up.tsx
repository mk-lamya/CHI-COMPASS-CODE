"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MailCheck } from "lucide-react";
import { Btn } from "@/components/ui-bits";
import { CooldownNote, useCooldown } from "@/components/cooldown";

type Pending = { what: string; run: () => void };

/**
 * Organiser changes need a fresh 6-digit code sent by email. `guard(what, run)` runs the change right away
 * if a code was confirmed in the last 10 minutes, otherwise it asks for a code first.
 */
/** How long a confirmed code unlocks changes (matches STEP_UP_TTL on the server). */
export const STEP_UP_MS = 10 * 60 * 1000;

export function useStepUp() {
  const [until, setUntil] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/admin/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d?.verifiedUntil && setUntil(d.verifiedUntil))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const guard = useCallback(
    (what: string, run: () => void) => {
      if (until > Date.now()) run();
      else setPending({ what, run });
    },
    [until]
  );

  const ui = pending ? (
    <CodeDialog
      what={pending.what}
      onVerified={(u) => {
        setUntil(u);
        pending.run();
        setPending(null);
      }}
      onCancel={() => setPending(null)}
    />
  ) : null;

  /** Forget the unlock (e.g. the server says the 10 minutes are over). */
  const reset = useCallback(() => setUntil(0), []);

  return { guard, ui, until, reset };
}

function CodeDialog({ what, onVerified, onCancel }: { what: string; onVerified: (until: number) => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("Sending a code to your email…");
  const [outbox, setOutbox] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { left, total, start } = useCooldown();

  const send = useCallback(async () => {
    setError("");
    setNote("Sending a code to your email…");
    try {
      const res = await fetch("/api/admin/code", { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (d.email) setEmail(d.email);
      if (res.ok) {
        setOutbox(d.delivery === "outbox");
        setNote(`We sent a 6-digit code to ${d.email}. It expires in 10 minutes.`);
        start(d.retryAfter ?? 30);
      } else if (res.status === 429 && d.retryAfter) {
        // Too soon: the last code is still valid; count down until a new one can be sent
        setNote("Your last code is still valid. Check your email.");
        start(d.retryAfter);
      } else {
        setNote("");
        setError(d.error ?? "Could not send the code.");
      }
    } catch {
      setNote("");
      setError("Could not reach the server. Check your connection.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    ref.current?.showModal();
    input.current?.focus();
    void Promise.resolve().then(send); // send the first code as soon as the dialog opens
  }, [send]);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/code", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        ref.current?.close();
        onVerified(d.verifiedUntil ?? Date.now() + 10 * 60 * 1000);
      } else setError(d.error ?? "That code is not correct.");
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="code-title"
      aria-describedby="code-desc"
      onCancel={onCancel}
      className="m-auto w-[min(480px,calc(100%-1.5rem))] rounded-3xl border bg-card p-6 text-card-foreground shadow-2xl backdrop:bg-[#17223d]/60 backdrop:backdrop-blur-sm"
    >
      <form onSubmit={verify} className="space-y-4">
        <div className="flex items-start gap-3">
          <MailCheck aria-hidden className="mt-1 size-7 shrink-0 text-primary" />
          <div>
            <h2 id="code-title" className="text-xl font-bold">
              Confirm it’s you
            </h2>
            <p id="code-desc" className="text-muted-foreground">
              To {what}, enter the verification code sent to {email || "your email"}.
            </p>
          </div>
        </div>
        <p role="status" className="text-sm empty:hidden">
          {note}
        </p>
        {outbox && (
          <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
            Email sending is not set up on this server yet, so the message was saved in the server’s outbox folder (.data/outbox).
          </p>
        )}
        <div>
          <label htmlFor="step-code" className="mb-1 block font-bold">
            Verification code
          </label>
          <input
            ref={input}
            id="step-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "code-err" : undefined}
            className="min-h-11 w-full rounded-lg border-2 bg-background px-3 text-2xl tracking-[0.4em] tabular-nums"
          />
        </div>
        <p id="code-err" role="alert" className="font-medium text-destructive empty:hidden">
          {error}
        </p>
        <CooldownNote left={left} total={total} />
        <div className="flex flex-wrap gap-2">
          <Btn type="submit" disabled={busy || code.length !== 6} className="rounded-full">
            {busy ? "Checking…" : "Verify"}
          </Btn>
          <Btn type="button" variant="outline" className="rounded-full whitespace-nowrap" onClick={send} disabled={left > 0}>
            Send a new code
            {left > 0 && (
              <span aria-hidden className="tabular-nums">
                ({left} s)
              </span>
            )}
          </Btn>
          <Btn
            type="button"
            variant="ghost"
            className="rounded-full"
            onClick={() => {
              ref.current?.close();
              onCancel();
            }}
          >
            Cancel
          </Btn>
        </div>
      </form>
    </dialog>
  );
}
