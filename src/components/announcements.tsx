"use client";
import { useEffect, useState } from "react";
import { Coffee, Megaphone, Sunrise, Utensils, X } from "lucide-react";
import { useAdmin } from "@/lib/store";
import { useHydrated } from "./providers";
import { cn } from "@/lib/utils";
import { ANNOUNCEMENT_MS } from "@/lib/shared-settings";

export { ANNOUNCEMENT_MS };
const OUT_MS = 250;

/**
 * Organiser announcements at the top of every page. Each one disappears 1 minute after the organiser sent it
 * (at the same moment on every attendee device), or earlier if the attendee closes it. Its phone notification
 * (Settings → Notifications) is removed at the same time.
 */
export function AnnouncementBanner() {
  const ready = useHydrated();
  const { announcements, dismissed, dismiss } = useAdmin();
  // 0 until the page is running (reading the clock while the page is pre-rendered isn't allowed)
  const [now, setNow] = useState(0);
  // Announcements sliding away (their minute is up, or the attendee closed one)
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  // …and the ones that have finished sliding away (removed at once, not at the next clock tick)
  const [gone, setGone] = useState<Record<string, true>>({});
  const live = ready && now ? announcements.filter((a) => !dismissed.includes(a.id) && !gone[a.id] && now < a.at + ANNOUNCEMENT_MS + OUT_MS).slice(0, 2) : [];
  const pending = ready ? announcements.filter((a) => !dismissed.includes(a.id) && (!now || now < a.at + ANNOUNCEMENT_MS)).length : 0;

  // Tick every second while something may still be on screen
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = pending ? setInterval(tick, 1000) : undefined;
    return () => {
      clearTimeout(first);
      if (t) clearInterval(t);
    };
  }, [pending]);

  // When its line runs out (its minute is up), slide it away and then remove it. Timed in JS, so reduced motion works too.
  const leave = (id: string) => {
    setLeaving((l) => (l[id] ? l : { ...l, [id]: true }));
    setTimeout(() => setGone((g) => ({ ...g, [id]: true })), OUT_MS);
  };
  const liveKey = live.map((a) => `${a.id}:${a.at}`).join(",");
  useEffect(() => {
    if (!liveKey) return;
    const timers = liveKey.split(",").map((k) => {
      const [id, at] = k.split(":");
      return setTimeout(() => leave(id), Math.max(0, Number(at) + ANNOUNCEMENT_MS - Date.now()));
    });
    return () => timers.forEach(clearTimeout);
  }, [liveKey]);
  const close = (id: string) => {
    leave(id);
    setTimeout(() => dismiss(id), OUT_MS);
  };
  // Remove expired announcement notifications from the phone too
  useEffect(() => {
    if (!ready || pending) return;
    navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage("sweep-notifications")).catch(() => {});
  }, [ready, pending]);

  return (
    <div role="status" aria-live="polite" className="empty:hidden">
      {live.map((a) => (
        <Item key={a.id} a={a} now={now} leaving={!!leaving[a.id]} onEnd={() => leave(a.id)} onClose={() => close(a.id)} />
      ))}
    </div>
  );
}

type Ann = { id: string; text: string; level: "info" | "urgent"; at: number; auto?: "dayStart" | "lunch" | "coffee" };
/** Automatic announcements (from the program's timetable) get their own icon */
const AUTO_ICON = { dayStart: Sunrise, lunch: Utensils, coffee: Coffee };
/** One announcement. Its line starts where it is when it first appears and then runs in real time. */
function Item({ a, now, leaving, onEnd, onClose }: { a: Ann; now: number; leaving: boolean; onEnd: () => void; onClose: () => void }) {
  const [elapsed] = useState(() => Math.min(ANNOUNCEMENT_MS, Math.max(0, now - a.at)));
  const Icon = a.auto ? AUTO_ICON[a.auto] : Megaphone;
  return (
    <div
      data-ui="announcement"
      className={cn(
        "announce relative flex items-start gap-3 overflow-hidden px-4 py-3",
        a.level === "urgent" ? "bg-destructive text-white" : "bg-accent text-accent-foreground",
        leaving && "announce-out"
      )}
    >
      <Icon aria-hidden className="announce-icon mt-0.5 size-5 shrink-0" />
      <p className="flex-1">
        <span className="font-bold">{a.level === "urgent" ? "Urgent from organizers: " : a.auto ? "Reminder: " : "From organizers: "}</span>
        {a.text}
      </p>
      <button onClick={onClose} className="-m-2 inline-flex size-11 items-center justify-center rounded-lg" aria-label="Dismiss announcement">
        <X aria-hidden className="size-5" />
      </button>
      {/* Time left: when the line runs out, the announcement slides away */}
      <span
        aria-hidden
        className="announce-timer absolute inset-x-0 bottom-0 h-1 origin-left bg-current opacity-40"
        style={{ animationDuration: `${ANNOUNCEMENT_MS}ms`, animationDelay: `${-elapsed}ms` }}
        onAnimationEnd={(e) => e.animationName === "announce-timer" && onEnd()}
      />
    </div>
  );
}
