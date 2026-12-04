"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BatteryMedium, CalendarHeart, Map, Sparkles } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { useTour } from "@/lib/tour";
import { ENERGY_BUDGET } from "@/lib/energy";
import { fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "2026-04-13", "2026-04-17" → "April 13–17, 2026" (or "April 29 – May 3, 2026") */
function dateRange(days: string[]) {
  const d = (k: string) => new Date(`${k}T12:00:00Z`);
  const f = (k: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(d(k));
  const [a, b] = [days[0], days.at(-1)!];
  if (a === b) return f(a, { month: "long", day: "numeric", year: "numeric" });
  return a.slice(0, 7) === b.slice(0, 7)
    ? `${f(a, { month: "long", day: "numeric" })}–${f(b, { day: "numeric" })}, ${f(b, { year: "numeric" })}`
    : `${f(a, { month: "long", day: "numeric" })} – ${f(b, { month: "long", day: "numeric", year: "numeric" })}`;
}

const rise = (delay: string) => cn("animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-700", delay);

/**
 * Shown once, right after Get started: a personal welcome built from what the attendee just told us
 * (name, interests, pace, topics to discover) and the first day the planner built for them.
 */
export function WelcomeMessage({ p, planned }: { p: Indexed; planned: number[] }) {
  const router = useRouter();
  const { card, interests, discover, needs, firstTimer, prefs } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, []);

  const first = card.name.trim().split(/\s+/)[0];
  const city = p.meta.location.split(",").at(-1)?.trim() || p.meta.location;
  const label = (id: string) => p.topicById.get(id)?.label ?? id;
  const sessions = planned.map((id) => p.sessionById.get(id)).filter((s) => !!s).sort((a, b) => a.st - b.st);
  const opening = sessions[0];
  const room = opening?.r != null ? p.roomById.get(opening.r)?.n : undefined;
  const days = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][p.days.length - 1] ?? String(p.days.length);

  return (
    <article aria-labelledby="welcome-h" className="mx-auto w-full max-w-5xl space-y-6">
      <header
        className={cn(
          "relative overflow-hidden rounded-3xl bg-[#294270] bg-[url(/chi2027-banner.svg)] bg-[length:auto_96px] bg-[position:72%_100%] bg-no-repeat px-6 pt-8 pb-[120px] text-white shadow-lg md:bg-[length:100%_auto] md:bg-bottom md:px-12 md:pt-12 md:pb-[calc(12.5%+2rem)]",
          rise("")
        )}
      >
        <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-sm font-medium tracking-wide">
          <Sparkles aria-hidden className="size-4 text-[#f4b32b]" />
          {p.meta.name} · {city} · {dateRange(p.days)}
        </p>
        <h1 id="welcome-h" ref={heading} tabIndex={-1} className="mt-5 max-w-3xl text-4xl leading-tight font-bold tracking-tight outline-none md:text-6xl">
          {first ? `Welcome to CHI, ${first}.` : `Welcome to ${p.meta.name}.`}
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/90 md:text-xl">
          {firstTimer === false
            ? `Welcome back. For ${days} days, ${city} brings the CHI community together again, and this time your program is ready before you arrive.`
            : `This is your first CHI. For ${days} days, ${city} becomes home to the people shaping how humans and technology meet, and you are now one of them.`}
        </p>
      </header>

      <ul className="grid gap-4 md:grid-cols-3" aria-label="Your CHI at a glance">
        <li className={cn("rounded-2xl border bg-card p-5 shadow-sm", rise("delay-150"))}>
          <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
            <Sparkles aria-hidden className="size-4 text-primary" /> Your interests
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {interests.slice(0, 4).map((t) => (
              <li key={t} className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{label(t)}</li>
            ))}
          </ul>
          {interests.length > 4 && <p className="mt-2 text-sm text-muted-foreground">and {interests.length - 4} more</p>}
        </li>

        <li className={cn("rounded-2xl border bg-card p-5 shadow-sm", rise("delay-300"))}>
          <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
            <CalendarHeart aria-hidden className="size-4 text-primary" /> Your first day
          </h2>
          {opening ? (
            <>
              <p className="mt-3 text-2xl font-bold">
                {sessions.length} session{sessions.length === 1 ? "" : "s"} <span className="text-base font-medium text-muted-foreground">planned</span>
              </p>
              <p className="mt-1 text-sm">
                It opens at <strong>{fmtTime(opening.st, p.meta.tz, prefs.clock24)}</strong> with <strong>{opening.n}</strong>
                {room ? ` in ${room}` : ""}.
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm">Your first day is open. Pick sessions whenever you like.</p>
          )}
        </li>

        <li className={cn("rounded-2xl border bg-card p-5 shadow-sm", rise("delay-500"))}>
          <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
            <BatteryMedium aria-hidden className="size-4 text-primary" /> Your pace
          </h2>
          <p className="mt-3 text-2xl font-bold capitalize">
            {needs.energy} <span className="text-base font-medium text-muted-foreground normal-case">energy · {ENERGY_BUDGET[needs.energy]} a day</span>
          </p>
          <p className="mt-1 text-sm">
            {discover.length ? <>Room to discover something new: <strong>{discover.map(label).join(", ")}</strong>.</> : "Breaks are part of the plan, not a gap in it."}
          </p>
        </li>
      </ul>

      <section aria-label="A note before you go" className={cn("rounded-2xl border bg-card p-6 shadow-sm md:p-8", rise("delay-700"))}>
        <p className="text-sm font-medium text-muted-foreground">
          {p.sessions.length.toLocaleString("en-US")} sessions · {p.contents.length.toLocaleString("en-US")} papers and talks · {p.rooms.length} rooms, and one program shaped around you.
        </p>
        <blockquote className="mt-4 border-l-4 border-[#f4b32b] pl-4 text-xl leading-relaxed font-medium md:text-2xl">
          Make it a CHI to remember: listen closely, rest when you need to, and say hello to someone whose work surprises you.
        </blockquote>
        <p className="mt-3 text-sm text-muted-foreground">Compass, your guide for the week</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => router.push(opening ? `/plan?day=${p.days[0]}` : "/plan")}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 font-bold text-primary-foreground shadow hover:ring-2 hover:ring-primary/40"
          >
            Open my first day <ArrowRight aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => (router.push("/"), useTour.getState().start())}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-6 font-bold text-primary hover:bg-primary/5"
          >
            <Map aria-hidden className="size-5" /> Show me around
          </button>
        </div>
      </section>
    </article>
  );
}
