"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, BadgeCheck, Copy, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { useApp } from "@/lib/store";
import { deviceKey } from "./connect/common";
import { Btn } from "./ui-bits";

type Person = { person: number; domain: string };
async function call<T>(url: string, method: "GET" | "POST" | "PUT" = "GET", body?: object): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: { "Content-Type": "application/json", "x-device-key": deviceKey() }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong. Try again.");
  return j as T;
}
export const confirmedText = (domain: string) => (domain === "orcid.org" ? "Confirmed with ORCID" : `Confirmed (@${domain})`);

/** What came back from orcid.org. */
const RESULT: Record<string, string> = {
  other: "That ORCID iD isn’t the one on this author’s papers. Sign out at orcid.org if it isn’t yours, or choose your own name.",
  canceled: "The ORCID sign-in was canceled.",
  failed: "ORCID didn’t confirm the sign-in. Try again.",
  expired: "The ORCID sign-in took too long. Try again.",
};
const readResult = () => (typeof window === "undefined" ? "" : (RESULT[new URLSearchParams(window.location.search).get("orcid") ?? ""] ?? ""));

/**
 * For a name from the program: proof that it's really them, without anyone having to approve it. ORCID (the iD ACM
 * published with their paper) or a code to a work address with their name in it.
 */
export function EmailVerify({ id }: { id: string }) {
  const card = useApp((s) => s.card);
  const setCard = useApp((s) => s.setCard);
  const [orcid, setOrcid] = useState<{ login: boolean; ids: string[] } | null>(null);
  const [result] = useState(readResult);
  const done = card.verified?.person === card.person;
  useEffect(() => {
    if (done || !card.person) return;
    let live = true;
    call<{ login: boolean; ids: string[] }>(`/api/identity/orcid?person=${card.person}`).then(
      (x) => live && setOrcid(x),
      () => live && setOrcid({ login: false, ids: [] })
    );
    return () => void (live = false);
  }, [done, card.person]);

  if (done)
    return (
      <p role="status" className="flex items-center gap-2 rounded-xl border-2 border-[var(--ok)] p-3 font-medium text-[var(--ok)]">
        <BadgeCheck aria-hidden className="size-6 shrink-0" /> {confirmedText(card.verified?.domain ?? "")}. Your name is yours in CHI Compass.
      </p>
    );
  const ok = (x: Person) => setCard({ verified: { person: x.person, domain: x.domain } });
  const has = !!orcid?.ids.length;
  return (
    <div role="group" aria-label="Confirm it’s you" className="space-y-4 rounded-xl border-2 border-primary bg-card p-4">
      <div>
        <p className="flex items-center gap-2 font-bold">
          <ShieldCheck aria-hidden className="size-5 text-primary" /> Confirm it’s you
        </p>
        <p className="text-sm">So nobody can use another person’s name. It’s instant{has ? ": choose one of these." : "."}</p>
      </div>
      {result && (
        <p role="alert" className="flex items-start gap-2 text-sm font-medium text-[var(--warn)]">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {result}
        </p>
      )}
      {!orcid ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden className="size-5 animate-spin" /> Checking what we can use…
        </p>
      ) : (
        <>
          {has && orcid.login && <OrcidLogin />}
          {has && <OrcidRecord ids={orcid.ids} open={!orcid.login} onDone={ok} />}
          <WorkEmail id={id} first={!has} onDone={ok} />
        </>
      )}
      <p className="text-sm text-muted-foreground">We keep only a scrambled fingerprint of your address or ORCID iD. If none of these works for you, check “I’m not in the program”: everything opens, without the link to your papers.</p>
    </div>
  );
}

/** The ORCID mark, drawn here so nothing is loaded from elsewhere. */
const OrcidMark = () => (
  <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#a6ce39] text-sm font-bold text-[#1b2847]">
    iD
  </span>
);

function OrcidLogin() {
  const person = useApp((s) => s.card.person);
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div>
      <Btn
        type="button"
        disabled={busy}
        className="w-full"
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            window.location.assign((await call<{ url: string }>("/api/identity/orcid", "POST", { person, kind: "login", back: path === "/start" ? "/start#profile" : "/card" })).url);
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <OrcidMark />} Sign in with ORCID
      </Btn>
      <p role="alert" className="mt-1 text-sm font-medium text-destructive empty:hidden">
        {err}
      </p>
    </div>
  );
}

/** Without signing in: a one-time code on the public ORCID record. */
function OrcidRecord({ ids, open, onDone }: { ids: string[]; open: boolean; onDone: (x: Person) => void }) {
  const person = useApp((s) => s.card.person);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr("");
    setNote("");
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <details open={open} className="rounded-xl border p-3">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
        <OrcidMark /> {open ? "Use your ORCID record" : "Or use your ORCID record, without signing in here"}
      </summary>
      <div className="space-y-3 pt-2 text-sm">
        {!code ? (
          <>
            <p>You add a short code to your public ORCID record, we look for it, and you can remove it right after. Takes about a minute.</p>
            <Btn type="button" variant={open ? "primary" : "outline"} disabled={busy} onClick={() => run(async () => setCode((await call<{ code: string }>("/api/identity/orcid", "POST", { person, kind: "record" })).code))}>
              {busy && <Loader2 aria-hidden className="size-5 animate-spin" />} Get my code
            </Btn>
          </>
        ) : (
          <>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Sign in to your record{ids.length > 1 ? "s" : ""}:{" "}
                {ids.map((x) => (
                  <a key={x} href={`https://orcid.org/my-orcid?orcid=${x}`} target="_blank" rel="noreferrer" className="mr-2 inline-flex min-h-11 items-center gap-1 font-bold text-primary underline">
                    {x} <ExternalLink aria-hidden className="size-4" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ))}
              </li>
              <li>
                Under <strong>Keywords</strong>, add this code and set its visibility to <strong>Everyone</strong>:
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <code className="rounded-lg bg-muted px-3 py-2 text-base font-bold tracking-wider select-all">{code}</code>
                  <Btn type="button" variant="ghost" onClick={() => navigator.clipboard?.writeText(code).then(() => setNote("Code copied."), () => setNote("Select the code and copy it."))}>
                    <Copy aria-hidden className="size-5" /> Copy
                  </Btn>
                </span>
              </li>
              <li>Come back and check it.</li>
            </ol>
            <Btn type="button" disabled={busy} onClick={() => run(async () => onDone(await call<Person>("/api/identity/orcid", "PUT", { person })))}>
              {busy && <Loader2 aria-hidden className="size-5 animate-spin" />} I added it, check now
            </Btn>
          </>
        )}
        <p role="status" className="font-medium empty:hidden">
          {note}
        </p>
        <p role="alert" className="font-medium text-destructive empty:hidden">
          {err}
        </p>
      </div>
    </details>
  );
}

/** A 6-digit code to an address at the author's institution with their name in it (or the one on the registration list). */
function WorkEmail({ id, first, onDone }: { id: string; first: boolean; onDone: (x: Person) => void }) {
  const person = useApp((s) => s.card.person);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState("");
  const [mailed, setMailed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr("");
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const r = await call<{ mailed: string }>("/api/identity", "POST", { person, email });
      setMailed(r.mailed !== "outbox");
      if (r.mailed === "outbox") setErr("Email isn’t set up on this server yet, so no code could be sent. Use ORCID, or tell the organizers.");
      setSent(email);
      setCode("");
      setWait(60);
    });
  const confirm = () => run(async () => onDone(await call<Person>("/api/identity", "PUT", { code })));
  const input = "min-h-11 w-full rounded-lg border-2 bg-background px-3";
  // Not a form element: the field also sits inside Profile's form
  const onEnter = (f: () => void, ok: boolean) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (ok && !busy) f();
  };
  return (
    <details open={first} className="rounded-xl border p-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold">{first ? "Use your university or work email" : "Or use your university or work email"}</summary>
      <div className="space-y-3 pt-2">
        {!sent ? (
          <>
            <p className="text-sm">An address at your institution in the program, with your name in it. A personal address doesn’t show who you are.</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-56 flex-1">
                <label htmlFor={id + "-email"} className="mb-1 block font-medium">
                  University or work email
                </label>
                <input id={id + "-email"} type="email" inputMode="email" autoComplete="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={onEnter(send, email.includes("@"))} placeholder="name@university.edu" className={input} />
              </div>
              <Btn type="button" onClick={send} disabled={busy || !email.includes("@")}>
                {busy && <Loader2 aria-hidden className="size-5 animate-spin" />} Send code
              </Btn>
            </div>
          </>
        ) : (
          <>
            <p role="status">
              {mailed ? (
                <>
                  We sent a 6-digit code to <strong className="break-all">{sent}</strong>. It’s valid for 10 minutes.
                </>
              ) : (
                <>
                  Waiting for the code for <strong className="break-all">{sent}</strong>.
                </>
              )}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-40 flex-1">
                <label htmlFor={id + "-code"} className="mb-1 block font-medium">
                  Code from the email
                </label>
                <input id={id + "-code"} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} onKeyDown={onEnter(confirm, code.length === 6)} className={input + " tracking-[0.3em]"} />
              </div>
              <Btn type="button" onClick={confirm} disabled={busy || code.length !== 6}>
                {busy && <Loader2 aria-hidden className="size-5 animate-spin" />} Confirm
              </Btn>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn type="button" variant="ghost" onClick={send} disabled={busy || wait > 0}>
                {wait > 0 ? `Send again in ${wait} s` : "Send again"}
              </Btn>
              <Btn type="button" variant="ghost" onClick={() => (setSent(""), setErr(""))}>
                Use another email
              </Btn>
            </div>
          </>
        )}
        <p role="alert" className="text-sm font-medium text-destructive empty:hidden">
          {err}
        </p>
      </div>
    </details>
  );
}
