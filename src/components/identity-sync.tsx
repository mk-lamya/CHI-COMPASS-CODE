"use client";
import { useEffect } from "react";
import { useApp } from "@/lib/store";
import { deviceKey } from "./connect/common";

/** Keeps the copy of this device's confirmed name in step with the server (organizers can release a name). */
export function IdentitySync() {
  const person = useApp((s) => s.card.person);
  useEffect(() => {
    if (!person) return;
    let live = true;
    const pull = () =>
      document.visibilityState === "visible" &&
      fetch("/api/identity", { cache: "no-store", headers: { "x-device-key": deviceKey() } })
        .then((r) => (r.ok ? r.json() : undefined))
        .then((x: { person?: number; domain?: string } | null | undefined) => {
          if (!live || x === undefined) return;
          const { card, setCard } = useApp.getState();
          const next = x && x.person && x.person === card.person ? { person: x.person, domain: x.domain ?? "" } : undefined;
          if (card.verified?.person !== next?.person || card.verified?.domain !== next?.domain) setCard({ verified: next });
        })
        .catch(() => {});
    pull();
    const t = setInterval(pull, 60000);
    document.addEventListener("visibilitychange", pull);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", pull);
    };
  }, [person]);
  return null;
}
