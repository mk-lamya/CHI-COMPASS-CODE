"use client";
import { useEffect } from "react";
import { useApp } from "@/lib/store";
import { deviceKey } from "./connect/common";

let queue: Promise<void> = Promise.resolve(); // one request at a time, so a removal can't be overtaken by an older update
let last = "";

/** Brings the server in line with the attendee's choice: shares (and keeps it current), or removes it. Retries until it worked. */
async function settle() {
  const { access, saved, setAccess } = useApp.getState();
  const on = access.share && access.needs.length > 0;
  if (!on && !access.sent) return;
  const body = JSON.stringify({ needs: access.needs, sessions: saved });
  if (on && access.sent && last === body) return;
  // Marked before sending: if the answer is lost, a later removal still happens
  if (on && !access.sent) setAccess({ sent: true });
  try {
    const r = await fetch("/api/access", { method: on ? "PUT" : "DELETE", headers: { "Content-Type": "application/json", "x-device-key": deviceKey() }, ...(on ? { body } : {}) });
    if (!r.ok) return;
    last = on ? body : "";
    if (!on) setAccess({ sent: false });
  } catch {
    // offline: the next try settles it
  }
}

export function AccessSync() {
  const access = useApp((s) => s.access);
  const saved = useApp((s) => s.saved);
  useEffect(() => {
    const run = () => void (queue = queue.then(settle));
    const first = setTimeout(run, access.share ? 1200 : 0);
    const t = setInterval(run, 20000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [access, saved]);
  return null;
}
