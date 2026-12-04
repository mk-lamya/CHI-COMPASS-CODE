"use client";
import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Btn } from "./ui-bits";
import { deviceKey } from "./connect/common";

/** This device's outings key (outings have their own key), if it has one. */
const outingKey = (): Record<string, string> => {
  try {
    const k = JSON.parse(localStorage.getItem("chi-compass-outings") ?? "null")?.key;
    return typeof k === "string" ? { "x-outing-key": k } : {};
  } catch {
    return {};
  }
};
/**
 * Saves the subscription with this device's Connect and outings keys, so everything meant for this attendee
 * (meeting requests, chat messages, people joining their outing or meetup) reaches this phone.
 */
const register = (sub: PushSubscription) =>
  fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json", "x-device-key": deviceKey(), ...outingKey() }, body: JSON.stringify({ subscription: sub.toJSON() }) });

/** Re-sends this device's keys (e.g. after creating or joining a first outing). Does nothing if notifications are off. */
export function refreshPush() {
  navigator.serviceWorker?.getRegistration().then((reg) => reg?.pushManager.getSubscription()).then((sub) => sub && register(sub)).catch(() => {});
}

type State = "loading" | "unsupported" | "ios-install" | "off" | "on" | "denied";

const b64ToBytes = (s: string) => {
  const raw = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

async function current(): Promise<State> {
  if (!("serviceWorker" in navigator) || !("Notification" in window)) return "unsupported";
  if (!("PushManager" in window)) return isIos() && !standalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Turns organiser announcements on or off as notifications on this device (Web Push, works with the app closed). */
export function useNotifications() {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState("");
  useEffect(() => {
    current().then(setState, () => setState("unsupported"));
    // Already subscribed (e.g. before meeting notifications existed): link it to this device once per visit
    navigator.serviceWorker?.getRegistration().then((reg) => reg?.pushManager.getSubscription()).then((sub) => sub && register(sub)).catch(() => {});
  }, []);
  const enable = async () => {
    setError("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const { publicKey } = await (await fetch("/api/push")).json();
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      const r = await register(sub);
      if (!r.ok) throw new Error();
      setState("on");
    } catch {
      setError("Couldn’t turn on notifications in this browser. Announcements still appear at the top of the app.");
    }
  };
  const disable = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setState("off");
  };
  return { state, error, enable, disable };
}

/** Settings block: explains what is sent and lets the attendee switch it on or off. */
export function NotificationSettings() {
  const { state, error, enable, disable } = useNotifications();
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">Get organizer announcements, meeting requests, chat messages, updates on problems you report, and people joining your outings and meetups as notifications, even when the app is closed. No personal data is needed.</p>
      {state === "on" && (
        <p className="flex items-center gap-2 font-medium text-[var(--ok)]">
          <Bell aria-hidden className="size-5" /> Notifications are on for this device.
        </p>
      )}
      {state === "denied" && <p>Notifications are blocked for this site. Allow them in your browser’s site settings, then come back.</p>}
      {state === "unsupported" && <p>This browser can’t receive notifications. Announcements still appear at the top of the app.</p>}
      {state === "ios-install" && <p>On iPhone and iPad: tap Share, then “Add to Home Screen”, and open CHI Compass from there to turn on notifications.</p>}
      {state === "off" && (
        <Btn onClick={enable}>
          <Bell aria-hidden className="size-5" /> Turn on notifications
        </Btn>
      )}
      {state === "on" && (
        <Btn variant="outline" onClick={disable}>
          <BellOff aria-hidden className="size-5" /> Turn off notifications
        </Btn>
      )}
      <p role="alert" className="font-medium text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}

/** Home: a one-time, dismissible suggestion to turn notifications on. */
export function NotificationPrompt() {
  const { state, error, enable } = useNotifications();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    let h = false;
    try {
      h = localStorage.getItem("chi-compass-notify-prompt") === "no";
    } catch {}
    const t = setTimeout(() => setHidden(h), 0);
    return () => clearTimeout(t);
  }, []);
  if (hidden || (state !== "off" && !error)) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem("chi-compass-notify-prompt", "no");
    } catch {}
  };
  return <NotifyCard title="Don’t miss room changes" text="Get announcements from the organizers on this device, even when the app is closed." error={error} onEnable={enable} onDismiss={dismiss} />;
}

/** The box that suggests turning notifications on: icon, text, then a full-width button on phones (beside it on wider screens). */
export function NotifyCard({ title, text, error, onEnable, onDismiss }: { title: string; text: string; error?: string; onEnable: () => void; onDismiss?: () => void }) {
  return (
    <section aria-label={title} className="relative overflow-hidden rounded-2xl border bg-card p-4 pl-5 shadow-sm">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-[#f4b32b]" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className={cn("flex min-w-0 flex-1 items-start gap-3", onDismiss && "pr-9 sm:pr-0")}>
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#f4b32b]/25 text-[#5a3a00] dark:text-[#f6c86a]">
            <BellRing className="size-6" />
          </span>
          <p className="min-w-0">
            <span className="block leading-snug font-bold">{title}</span>
            <span className="block text-sm text-muted-foreground">{text}</span>
          </p>
        </div>
        <Btn onClick={onEnable} className="w-full justify-center rounded-full sm:w-auto">
          <Bell aria-hidden className="size-5" /> Turn on
          <span className="sr-only"> notifications</span>
        </Btn>
        {onDismiss && (
          <button type="button" onClick={onDismiss} aria-label="No thanks, hide this" className="absolute top-1 right-1 inline-flex size-11 items-center justify-center rounded-full hover:bg-muted sm:static">
            <X aria-hidden className="size-5" />
          </button>
        )}
      </div>
      <p role="alert" className="mt-2 text-sm font-medium text-destructive empty:hidden">
        {error}
      </p>
    </section>
  );
}
