"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import { AlertTriangle, BatteryMedium, CalendarHeart, Coffee, Telescope, Wand2 } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { autoPlan, fitsNeeds, matchedTopics, overlaps, score } from "@/lib/recommend";
import { ENERGY_BUDGET, personalCost } from "@/lib/energy";
import { fmtDay, fmtDuration, fmtTime, minutes } from "@/lib/format";
import { PlanCalendarMenu } from "@/components/calendar-menu";
import { EnergyExplainer } from "@/components/energy-ui";
import { useHydrated } from "@/components/providers";
import { SessionCard } from "@/components/session-card";
import { Btn, DayPicker, EnergyRing, Loading, PageTitle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";

export default function Plan() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const app = useApp();
  const router = useRouter();
  // ?day=YYYY-MM-DD opens that day (e.g. after adding a session from the chat)
  const [day, setDay] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("day")));
  const [msg, setMsg] = useState("");
  const d = day ?? p?.days[0] ?? "";

  const mine = useMemo(
    () =>
      p
        ? app.saved
            .map((id) => p.sessionById.get(id)!)
            .filter((s) => s && p.dayOf(s.st) === d)
            .sort((a, b) => a.st - b.st)
        : [],
    [p, app.saved, d]
  );
  const recs = useMemo(() => {
    if (!p) return [];
    const set = new Set(app.interests);
    return (p.sessionsByDay.get(d) ?? [])
      .filter((s) => !app.saved.includes(s.id) && fitsNeeds(s, app.needs, p))
      .map((s) => ({ s, sc: score(s, set, p) }))
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc)
      .slice(0, 8);
  }, [p, app.interests, app.saved, app.needs, d]);

  // A few sessions on the topics they want to discover
  const fresh = useMemo(() => {
    if (!p || !app.discover.length) return [];
    const set = new Set(app.discover);
    const shown = new Set(recs.map((r) => r.s.id));
    return (p.sessionsByDay.get(d) ?? [])
      .filter((s) => !app.saved.includes(s.id) && !shown.has(s.id) && fitsNeeds(s, app.needs, p))
      .map((s) => ({ s, sc: score(s, set, p) }))
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc)
      .slice(0, 3);
  }, [p, app.discover, app.saved, app.needs, recs, d]);

  if (!p || !ready) return <Loading error={error} />;

  const budget = ENERGY_BUDGET[app.needs.energy];
  const used = mine.reduce((n, s) => n + personalCost(s, p, app.needs).points, 0);
  const tz = p.meta.tz;
  const mineSet = new Set(app.interests);

  // First time (Get started not done, or no interests yet): go through the Get started steps first
  const needsStart = !app.onboarded || !app.interests.length;
  const toStart = () => router.push(app.onboarded ? "/start#interests" : "/start");

  const build = () => {
    if (needsStart) return toStart();
    const plan = autoPlan(d, app.interests, app.needs, p, app.discover);
    const others = app.saved.filter((id) => {
      const s = p.sessionById.get(id);
      return s && p.dayOf(s.st) !== d;
    });
    app.setSaved([...others, ...plan.ids]);
    setMsg(
      plan.ids.length
        ? `Planned ${plan.ids.length} sessions for ${fmtDay(d, "long")}.${plan.used < plan.budget ? ` ${plan.budget - plan.used} of your ${plan.budget} energy is still free.` : ""}`
        : "No matching sessions found for this day. Try adding more interests."
    );
  };

  return (
    <div>
      <PageTitle title="My plan" intro="A day that fits your energy." icon={CalendarHeart} />
      <PageBanner id="tab-plan" alt="Hands writing in a day planner open on a wooden desk, next to a coffee and a croissant" focus="center" />
      <DayPicker days={p.days} value={d} onChange={(x) => (setDay(x), setMsg(""))} />

      <section aria-labelledby="budget-h" className="mb-8 flex flex-col gap-5 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center">
        <EnergyRing used={used} budget={budget} size={128} />
        <div className="flex-1 space-y-3">
          <h2 id="budget-h" className="text-xl font-bold">
            {fmtDay(d, "long")}
          </h2>
          <p className="flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-muted px-3 py-1 font-medium capitalize">{app.needs.energy} energy</span>
            <span className="rounded-full bg-muted px-3 py-1 font-medium">{mine.length} planned</span>
          </p>
          <EnergyExplainer used={used} budget={budget} level={app.needs.energy} />
          <div className="flex flex-wrap gap-3">
            <Btn onClick={build} className="rounded-full" data-tour="build">
              <Wand2 aria-hidden className="size-5" /> {mine.length ? "Rebuild my day" : "Build my day"}
            </Btn>
            <Link
              href="/settings?focus=pace"
              data-ui="btn"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-4 font-bold text-primary hover:bg-primary/10"
            >
              <BatteryMedium aria-hidden className="size-5" /> Change pace &amp; energy
              <span className="sr-only"> (in Settings: energy level, breaks, crowds and standing)</span>
            </Link>
            <PlanCalendarMenu ids={app.saved} p={p} onEmpty={() => (needsStart ? toStart() : setMsg("Nothing to add yet: tap Build my day, or add sessions from the suggestions, then add them to your calendar."))} />
          </div>
          {needsStart && (
            <p className="text-sm text-muted-foreground">
              First time here? Build my day starts with <Link href={app.onboarded ? "/start#interests" : "/start"} className="font-bold text-primary underline">Get started</Link>: pick your interests and energy (about a minute), and your day is built for you.
            </p>
          )}
          <p role="status" className="text-sm font-medium empty:hidden">
            {msg}
          </p>
        </div>
      </section>

      <div className="grid items-start gap-10 xl:grid-cols-2">
        <section aria-labelledby="timeline-h" data-tour="timeline">
          <h2 id="timeline-h" className="mb-4 text-2xl font-bold">
            Timeline
          </h2>
          {mine.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center text-muted-foreground">
              <CalendarHeart aria-hidden className="size-10 text-primary" />
              <p className="font-medium">Empty day. Build it or add from suggestions.</p>
            </div>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-dashed border-primary/40 pl-6">
              {mine.map((s, i) => {
                const prev = mine[i - 1];
                const gap = prev ? minutes(prev.en, s.st) : 0;
                const clash = prev && overlaps(prev, s);
                const m = matchedTopics(s, mineSet);
                return (
                  <Fragment key={s.id}>
                    {clash && (
                      <li className="relative">
                        <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--warn)] bg-card px-3 py-1.5 text-sm font-bold text-[var(--warn)]">
                          <AlertTriangle aria-hidden className="size-4" /> Clash with previous session
                        </span>
                      </li>
                    )}
                    {gap >= 30 && (
                      <li className="relative">
                        <span className="absolute top-1/2 -left-[33px] flex size-4 -translate-y-1/2 items-center justify-center rounded-full bg-muted ring-4 ring-background" aria-hidden />
                        <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm font-medium">
                          <Coffee aria-hidden className="size-4" /> {fmtDuration(gap)} break
                          <span className="sr-only">
                            {" "}from {fmtTime(prev.en, tz, app.prefs.clock24)} to {fmtTime(s.st, tz, app.prefs.clock24)}
                          </span>
                        </span>
                      </li>
                    )}
                    <li className="relative">
                      <span className="absolute top-6 -left-[33px] size-4 rounded-full bg-primary ring-4 ring-background" aria-hidden />
                      <SessionCard s={s} p={p} reason={m.length ? "Matches your interests" : undefined} />
                    </li>
                  </Fragment>
                );
              })}
            </ol>
          )}
        </section>

        <section aria-labelledby="recs-h">
          <h2 id="recs-h" className="mb-4 text-2xl font-bold">
            Suggested
          </h2>
          {recs.length === 0 ? (
            <p className="text-muted-foreground">No suggestions. Add interests or relax filters.</p>
          ) : (
            <ul className="space-y-4">
              {recs.map(({ s }) => {
                const clash = mine.find((x) => overlaps(x, s));
                return (
                  <li key={s.id}>
                    <SessionCard s={s} p={p} reason={clash ? "Clashes with something in your plan" : "Matches your interests"} />
                  </li>
                );
              })}
            </ul>
          )}
          {fresh.length > 0 && (
            <>
              <h3 className="mt-8 mb-4 flex items-center gap-2 text-xl font-bold">
                <Telescope aria-hidden className="size-6 text-primary" /> To discover
              </h3>
              <ul className="space-y-4">
                {fresh.map(({ s }) => (
                  <li key={s.id}>
                    <SessionCard s={s} p={p} headingLevel={4} reason={`New for you: ${s.tp.filter((t) => app.discover.includes(t)).map((t) => p.topicById.get(t)?.label).join(", ") || "a topic you want to discover"}`} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
