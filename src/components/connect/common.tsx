"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { ArrowLeft, IdCard, Lock } from "lucide-react";
import { PageBanner } from "@/components/photo";
import { useAdmin, useApp } from "@/lib/store";
import { cardMissing } from "@/components/card-fields";
import type { FeatureId } from "@/lib/shared-settings";
import { useHydrated } from "@/components/providers";
import { Loading, PageTitle } from "@/components/ui-bits";

/**
 * This device's random key for the Connect features (leaderboard, Q&A, meetups, meetings, chats).
 * It never leaves the device except as a request header, and the server stores only its hash.
 */
const KEY = "chi-compass-device";
let memo = "";
export function deviceKey() {
  if (memo) return memo;
  try {
    memo = localStorage.getItem(KEY) ?? "";
    if (!memo) {
      memo = crypto.randomUUID() + crypto.randomUUID();
      localStorage.setItem(KEY, memo);
    }
  } catch {
    memo ||= crypto.randomUUID() + crypto.randomUUID(); // private mode: works for this visit
  }
  return memo;
}

/** City outings keep their own device key; chats send it so outing group chats know who is in the group. */
const outingHeader = (): Record<string, string> => {
  try {
    const k = JSON.parse(localStorage.getItem("chi-compass-outings") ?? "null")?.key;
    return typeof k === "string" ? { "x-outing-key": k } : {};
  } catch {
    return {};
  }
};

export const authHeaders = (): Record<string, string> => ({ "x-device-key": deviceKey(), ...outingHeader() });

/** fetch with the device key; throws an Error with the server's message. */
export async function api<T>(url: string, method: "GET" | "POST" | "PATCH" = "GET", body?: object): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: { "Content-Type": "application/json", ...authHeaders() }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ?? `Something went wrong (${r.status}).`), { status: r.status, data: j });
  return j as T;
}

/** Loads `url` and refreshes it every `ms` while the page is visible (live Q&A, boards). */
export function useLive<T>(url: string | null, ms: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const live = useRef(true);
  const load = useCallback(async () => {
    if (!url) return;
    try {
      const d = await api<T>(url);
      if (live.current) {
        setData(d);
        setError("");
      }
    } catch (e) {
      if (live.current) setError((e as Error).message);
    }
  }, [url]);
  useEffect(() => {
    live.current = true;
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && load(), ms);
    return () => {
      live.current = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load, ms]);
  return { data, setData, error, setError, load };
}

/** Page wrapper: waits for settings, and shows a friendly note while the organisers haven't opened the feature. */
export function FeaturePage({
  feature,
  title,
  intro,
  icon,
  banner,
  children,
}: {
  feature: FeatureId;
  title: string;
  intro: string;
  icon: LucideIcon;
  /** a page photo under the title: [photo id, description for screen readers] */
  banner?: [string, string];
  children: React.ReactNode;
}) {
  const ready = useHydrated();
  const on = useAdmin((s) => s.features?.[feature]);
  const missing = cardMissing(useApp((s) => s.card));
  if (!ready) return <Loading />;
  return (
    <div className="page-in w-full">
      <BackToConnect />
      <PageTitle title={title} intro={on ? intro : undefined} icon={icon} />
      {banner && <PageBanner id={banner[0]} alt={banner[1]} focus="upper" />}
      {!on ? (
        <p className="rounded-2xl border bg-card p-5">{title} isn’t open yet. The organizers will open it closer to the conference.</p>
      ) : missing.length ? (
        <div className="space-y-3 rounded-2xl border-2 border-primary bg-card p-5">
          <p className="flex items-center gap-2 text-lg font-bold">
            <Lock aria-hidden className="size-5 text-primary" /> Fill in your profile first
          </p>
          <p>Connect features open once your profile shows who you are. Still needed: {missing.join(", ")}.</p>
          <Link href="/card" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 font-bold text-primary-foreground">
            <IdCard aria-hidden className="size-5" /> Open my profile
          </Link>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/** Back to the Connect page, at the top of every Connect page. */
export function BackToConnect() {
  return (
    <Link href="/connect" className="group mb-3 inline-flex min-h-11 items-center gap-2 rounded-full pr-3 font-bold text-primary hover:bg-primary/5">
      <ArrowLeft aria-hidden className="size-5 transition-transform group-hover:-translate-x-0.5" /> Connect
    </Link>
  );
}

/** Status line for actions (announced politely to screen readers). */
export function Status({ text, error }: { text?: string; error?: string }) {
  return (
    <>
      <p role="status" className="text-sm font-medium empty:hidden">
        {text}
      </p>
      <p role="alert" className="font-medium text-destructive empty:hidden">
        {error}
      </p>
    </>
  );
}

export const field = "min-h-11 w-full rounded-lg border-2 bg-background px-3";
export const label = "mb-1 block font-bold";

/** The current time, updated every `ms` (so "on now" lists stay fresh without reading the clock during render). */
export function useNow(ms = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
