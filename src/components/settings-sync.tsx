"use client";
import { useEffect } from "react";
import { useAdmin } from "@/lib/store";
import type { SharedSettings } from "@/lib/shared-settings";

const EVERY = 15_000; // check for organiser changes every 15 seconds while the app is visible

/** Keeps every attendee's app in step with the settings organisers choose in the dashboard. */
export function SettingsSync() {
  const apply = useAdmin((s) => s.applyShared);

  useEffect(() => {
    let alive = true;
    const pull = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (res.ok && alive) apply((await res.json()) as SharedSettings);
      } catch {
        // offline: keep the last known settings
      }
    };
    pull();
    const timer = setInterval(pull, EVERY);
    document.addEventListener("visibilitychange", pull);
    window.addEventListener("focus", pull);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pull);
      window.removeEventListener("focus", pull);
    };
  }, [apply]);

  return null;
}

/** Organiser change: saved on the server for everyone, then applied here at once. */
export async function saveShared(change: object): Promise<{ ok: true } | { ok: false; error: string; stepUp?: boolean }> {
  try {
    const res = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: d.error ?? "Could not save the change.", stepUp: !!d.stepUp };
    useAdmin.getState().applyShared(d as SharedSettings);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection." };
  }
}
