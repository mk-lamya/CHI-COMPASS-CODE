"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarHeart, Compass, GraduationCap, QrCode, Radio, type LucideIcon } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useAdmin, useApp } from "@/lib/store";
import { serendipity } from "@/lib/recommend";
import { ENERGY_BUDGET, personalCost } from "@/lib/energy";
import { useHydrated } from "@/components/providers";
import { SessionCard } from "@/components/session-card";
import { DayPicker, EnergyRing, Loading } from "@/components/ui-bits";
import { Countdown } from "@/components/countdown";
import { FeaturePrompts } from "@/components/feature-links";
import { NotificationPrompt } from "@/components/notifications";
import { HomeLeaderboard } from "@/components/connect/home-leaderboard";
import { EnergyExplainer } from "@/components/energy-ui";
import { Photo, venueKey } from "@/components/photo";

// Tile colours from the CHI 2027 banner palette
const TILES: { href: string; label: string; sub: string; icon: LucideIcon; tint: string }[] = [
  { href: "/plan", label: "My plan", sub: "Your sessions, at your pace", icon: CalendarHeart, tint: "bg-[#2e4ea2] text-white" },
  { href: "/explore", label: "Explore", sub: "Browse and search the program", icon: Compass, tint: "bg-[#ef7424] text-white" },
  { href: "/card", label: "Profile", sub: "Show your code and connect", icon: QrCode, tint: "bg-[#e17cab] text-[#1b2847]" },
  { href: "/start", label: "First-timer guide", sub: "New to CHI? Start here", icon: GraduationCap, tint: "bg-[#f4b32b] text-[#1b2847]" },
];

export default function Today() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const { onboarded, interests, discover, saved, needs } = useApp();
  const layout = useAdmin((s) => s.homeLayout); // chosen by organisers in the dashboard
  const [day, setDay] = useState<string | null>(null);

  const d = day ?? p?.days[0] ?? "";
  const mine = useMemo(
    () => (p ? saved.map((id) => p.sessionById.get(id)!).filter((s) => s && p.dayOf(s.st) === d).sort((a, b) => a.st - b.st) : []),
    [p, saved, d]
  );
  const surprise = useMemo(() => (p ? serendipity(interests, p, d, 1, needs.kinds, discover)[0] : undefined), [p, interests, d, needs.kinds, discover]);

  if (!p || !ready) return <Loading error={error} />;
  const used = mine.reduce((n, s) => n + personalCost(s, p, needs).points, 0);
  const budget = ENERGY_BUDGET[needs.energy];

  return (
    <div className="space-y-10">
      {/* Hero */}
      {/* Banner art sits along the bottom; padding-bottom reserves its height (320/2560 = 12.5% of the width).
          On phones it is cropped to the Pittsburgh skyline. */}
      <section
        aria-labelledby="hello"
        data-tour="hero"
        data-ui="hero" className="relative overflow-hidden rounded-3xl bg-[#294270] bg-[url(/chi2027-banner.svg)] bg-[length:auto_100px] bg-[position:72%_100%] bg-no-repeat px-5 pt-5 pb-[112px] text-white shadow-lg md:bg-[length:100%_auto] md:bg-bottom md:px-10 md:pt-7 md:pb-[calc(12.5%+0.75rem)]"
      >
        {/* Left: title and actions · Right (top on wide screens): countdown */}
        <div className="relative flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="inline-flex rounded-full bg-white/15 px-3 py-0.5 text-sm font-medium">Preview · {p.meta.name} program</p>
            <h1 id="hello" className="mt-2 text-3xl leading-tight font-bold tracking-tight md:text-5xl">
              Your CHI, your pace.
            </h1>
          </div>
          {layout === "banner" && <Countdown p={p} />}
        </div>
        <div className="relative mt-4 flex flex-wrap gap-3">
          {!onboarded ? (
            <Link href="/start" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f4b32b] px-6 font-bold text-[#1b2847] shadow hover:brightness-105 dark:bg-[var(--dark-accent)]">
              Get started <ArrowRight aria-hidden className="size-5" />
            </Link>
          ) : (
            <Link href="/now" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f4b32b] px-6 font-bold text-[#1b2847] shadow hover:brightness-105 dark:bg-[var(--dark-accent)]">
              <Radio aria-hidden className="size-5" /> What’s on now
            </Link>
          )}
        </div>
      </section>

      {/* Quick tiles */}
      {layout === "strip" && (
        <section aria-label="Countdown to the conference" className="py-2">
          <Countdown p={p} variant="strip" />
        </section>
      )}

      {layout === "banner" && (
      <nav aria-label="Shortcuts" data-tour="shortcuts">
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {TILES.map(({ href, label, sub, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 hover:border-primary">
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <span className="block font-bold group-hover:underline">{label}</span>
                  <span className="block text-sm text-muted-foreground">{sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      )}

      <NotificationPrompt />
      <FeaturePrompts />

      {/* Day */}
      <section aria-labelledby="day-h" className="space-y-4">
        <h2 id="day-h" className="text-2xl font-bold">
          Your day
        </h2>
        <DayPicker days={p.days} value={d} onChange={setDay} />
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <div data-tour="energy" className="flex items-center gap-5 rounded-2xl border bg-card p-5 lg:flex-col lg:justify-center">
            <EnergyRing used={used} budget={budget} />
            <div className="space-y-2 lg:text-center">
              <p className="text-lg font-bold">{mine.length ? `${mine.length} ${mine.length === 1 ? "session" : "sessions"} planned` : "Nothing planned yet"}</p>
              <EnergyExplainer used={used} budget={budget} level={needs.energy} />
              <Link href="/plan" className="inline-flex min-h-11 items-center gap-1 font-bold text-primary">
                Open plan <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </div>
          {mine.length > 0 ? (
            <ul className="grid gap-4 xl:grid-cols-2" aria-label="Planned sessions">
              {mine.slice(0, 4).map((s) => (
                <li key={s.id}>
                  <SessionCard s={s} p={p} compact />
                </li>
              ))}
            </ul>
          ) : (
            <Link href="/plan" className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center hover:bg-muted">
              <CalendarHeart aria-hidden className="size-10 text-primary" />
              <span className="font-bold">Build this day</span>
            </Link>
          )}
        </div>
      </section>

      {/* Venue */}
      <section aria-labelledby="venue-h" className="space-y-4">
        <h2 id="venue-h" className="text-2xl font-bold">
          Where it happens
        </h2>
        <div className="overflow-hidden rounded-xl border bg-card">
          <Photo id={venueKey(p.meta.location)} alt={`The conference venue, ${p.meta.location}`} imgClassName="aspect-[2/1] sm:aspect-[3/1]" className="border-b pb-1" />
          <p className="p-4">
            <strong>{p.meta.location}</strong>. The first-timer guide explains how a CHI day works and where to find quiet rooms.
          </p>
        </div>
      </section>

      {/* Surprise */}
      {surprise && (
        <section aria-labelledby="surprise-h" className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 id="surprise-h" className="inline-flex items-center gap-2 text-2xl font-bold">
              Something different
            </h2>
            <Link href="/explore" className="inline-flex min-h-11 items-center gap-1 font-bold text-primary">
              More <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
          <div className="max-w-2xl">
            <SessionCard s={surprise} p={p} reason={discover.some((t) => surprise.tp.includes(t)) ? "A topic you want to discover" : "Outside your usual topics"} />
          </div>
        </section>
      )}

      {/* Energy leaderboard, at the bottom */}
      <HomeLeaderboard />
    </div>
  );
}
