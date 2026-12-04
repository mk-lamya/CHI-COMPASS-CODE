"use client";
import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deviceKey } from "@/components/connect/common";

/** This device's other keys (outings, community directory), so the server can find those records too. */
function localKey(name: string): string | null {
  try {
    const k = JSON.parse(localStorage.getItem(name) ?? "null")?.key;
    return typeof k === "string" ? k : null;
  } catch {
    return null;
  }
}

/**
 * "Delete all my data": erases what the server holds for this device (points, posts, chats, meeting requests,
 * outings, notifications), then everything stored in this browser, and starts the app afresh.
 */
export function DeleteMyData() {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [err, setErr] = useState("");

  const run = async () => {
    setStep("busy");
    setErr("");
    try {
      const headers: Record<string, string> = { "x-device-key": deviceKey() };
      const out = localKey("chi-compass-outings"), com = localKey("chi-compass-community");
      if (out) headers["x-outing-key"] = out;
      if (com) headers["x-community-key"] = com;
      const r = await fetch("/api/me", { method: "DELETE", headers, cache: "no-store" });
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? "The server could not delete your data.");
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        await (await reg?.pushManager.getSubscription())?.unsubscribe();
      } catch {}
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith("chi-compass")) localStorage.removeItem(k);
        sessionStorage.clear();
      } catch {}
      // A full reload (not router.push) so the in-memory store starts empty too
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/";
    } catch (e) {
      setStep("confirm");
      setErr((e as Error).message + " Nothing in this browser was deleted; try again.");
    }
  };

  const pill = "inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-bold";
  if (step === "idle")
    return (
      <button type="button" data-ui="btn" onClick={() => setStep("confirm")} className={`${pill} border-2 border-[var(--warn)] text-[var(--warn)] hover:bg-[var(--warn)]/10`}>
        <Trash2 aria-hidden className="size-5" /> Delete all my data
      </button>
    );
  return (
    <div role="group" aria-labelledby="del-q" className="pop-in w-full space-y-3 rounded-xl border-2 border-[var(--warn)] p-4">
      <p id="del-q" className="font-bold">
        Delete everything? Your plan, card, interests and settings on this device, and your points, questions, meetups, meeting requests, chats and outings on the server. This can’t be undone.
      </p>
      {err && (
        <p role="alert" className="text-sm font-medium text-[var(--warn)]">
          {err}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" data-ui="btn" onClick={run} disabled={step === "busy"} className={`${pill} bg-[var(--warn)] text-white dark:text-[#1b2847] disabled:opacity-70`}>
          {step === "busy" ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Trash2 aria-hidden className="size-5" />}
          {step === "busy" ? "Deleting…" : "Yes, delete all my data"}
        </button>
        <button type="button" data-ui="btn" onClick={() => setStep("idle")} disabled={step === "busy"} className={`${pill} border-2 hover:bg-muted`}>
          Cancel
        </button>
      </div>
    </div>
  );
}
