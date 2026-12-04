"use client";
import { useEffect, useState } from "react";

/** A ticking cooldown (e.g. "ask for a new code in 27 s"). start(seconds) begins it; left is the seconds remaining. */
export function useCooldown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= until) setUntil(0);
    }, 250);
    return () => clearInterval(t);
  }, [until]);
  const left = until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
  const start = (seconds: number) => {
    const s = Math.max(1, Math.round(seconds));
    setTotal(s);
    setNow(Date.now());
    setUntil(Date.now() + s * 1000);
  };
  return { left, total, start };
}

/**
 * Visible countdown plus a quiet announcement for screen readers: said once when it starts and once when it ends,
 * not every second.
 */
export function CooldownNote({ left, total, what = "ask for a new code" }: { left: number; total: number; what?: string }) {
  if (!total) return null;
  return (
    <p className="text-sm font-medium">
      <span aria-hidden className="tabular-nums">
        {left > 0 ? `You can ${what} in ${left} s.` : `You can ${what} now.`}
      </span>
      <span role="status" className="sr-only">
        {left > 0 ? `You can ${what} in ${total} seconds.` : `You can ${what} now.`}
      </span>
    </p>
  );
}
