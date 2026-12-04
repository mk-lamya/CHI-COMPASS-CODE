"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Leaf, Medal, Trophy, Users } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { fmtDay } from "@/lib/format";
import { ACTIVITY_LABEL, BUDGET, POINTS, type ActivityType, type LeaderBoard } from "@/lib/social";
import { DayByCategory, useDayByCategory } from "@/components/connect/day-by-category";
import { FeaturePage, Status, api, useLive, useNow } from "@/components/connect/common";
import { useLeaderboardProfile } from "@/components/connect/home-leaderboard";
import { LetterAvatar } from "@/components/avatar";
import { cn } from "@/lib/utils";

/**
 * Energy leaderboard. One choice at the top, a day or the whole conference, decides everything below it: your points,
 * your sessions to check in to, and the board. A session counts on the day it takes place.
 */
export default function LeaderboardPage() {
  return (
    <FeaturePage feature="leaderboard" banner={["tab-community", "Conference attendees talking during a coffee break"]} title="Energy leaderboard" intro="Earn points for the sessions you attend and the people you meet, with a bonus for pacing yourself." icon={Trophy}>
      <Board />
    </FeaturePage>
  );
}

function Board() {
  const { data: p } = useProgramme();
  const { card, needs, saved } = useApp();
  const now = useNow();
  useLeaderboardProfile(true);
  // Starts on today during CHI, otherwise on the first day with something planned
  const [picked, setPicked] = useState<string | null>(null);
  const first = useMemo(() => {
    if (!p) return "";
    const today = p.dayOf(now);
    if (p.days.includes(today)) return today;
    return p.days.find((d) => saved.some((id) => { const s = p.sessionById.get(id); return s && p.dayOf(s.st) === d; })) ?? p.days[0];
  }, [p, saved, now]);
  const scope = picked ?? first;
  const { data: raw, setData, error } = useLive<LeaderBoard>(scope ? `/api/leaderboard?scope=${scope}` : null, 20000);
  // While another day is loading, don't show the previous one's rows under its name
  const data = raw?.scope === scope ? raw : null;
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const isDay = scope !== "all";
  const groups = useDayByCategory(p ?? null, isDay ? scope : "", raw?.me?.checkedIn ?? []);

  if (!p || !scope) return <Status error={error} text={error ? "" : "Loading the board…"} />;

  const checkIn = async (id: number, title: string) => {
    setErr("");
    setStatus("Saving…");
    try {
      setData(await api<LeaderBoard>("/api/leaderboard", "POST", { action: "checkin", sessionId: id, energy: needs.energy, scope }));
      setStatus(`Checked in to “${title}”. +${POINTS.session} points.`);
    } catch (e) {
      setStatus("");
      setErr((e as Error).message);
    }
  };
  const canCheckIn = (x: { st: number; en: number }) => !!raw && (raw.preview || (now >= x.st - 15 * 60000 && now <= x.en + 10 * 60000));
  const me = raw?.me;
  const today = me?.days.find((d) => d.day === scope);
  const name = isDay ? fmtDay(scope, "long") : "Whole conference";

  return (
    <div className="space-y-6">
      <HowToEarn budget={BUDGET[needs.energy]} />

      <div role="group" aria-label="Show a day or the whole conference" className="scroll-row -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
        {[...p.days, "all"].map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={scope === d}
            onClick={() => (setPicked(d), setStatus(""))}
            className={cn("min-h-11 shrink-0 rounded-full border-2 px-4 font-bold transition-colors", scope === d ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
          >
            {d === "all" ? "Whole conference" : fmtDay(d)}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* Your points */}
        <section aria-labelledby="me-h" className="space-y-4 rounded-2xl border bg-card p-5">
          <div className="flex items-center gap-3">
            <LetterAvatar name={me?.name ?? card.name} className="size-12 text-xl" />
            <div className="min-w-0">
              <h2 id="me-h" className="truncate text-xl font-bold">
                {me?.name ?? (card.name || "Your points")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {name}
                {data?.me?.rank ? ` · rank ${data.me.rank} of ${data.players}` : ""}
              </p>
            </div>
          </div>
          {!me ? (
            <p className="text-muted-foreground">You have no points yet. Check in to a session to start.</p>
          ) : isDay ? (
            <dl className="space-y-1">
              <Line label={`Sessions attended (${today?.sessions ?? 0} × ${POINTS.session})`} value={(today?.sessions ?? 0) * POINTS.session} />
              <Line label={!today?.sessions ? "Pace bonus" : today.bonus ? `Pace bonus: ${today.energy} of ${me.budget} energy used` : `Overachiever day: ${today.energy} energy, goal ${me.budget} (the pace bonus is for days within it)`} value={today?.bonus ?? 0} />
              <Line label="Questions, meetups and meetings" value={today?.connect ?? 0} />
              <Line label="Total for the day" value={today?.total ?? 0} strong />
            </dl>
          ) : (
            <dl className="space-y-1">
              {me.days.map((d) => (
                <Line key={d.day} label={fmtDay(d.day, "long")} value={d.total} />
              ))}
              {me.other > 0 && <Line label="Before or after CHI" value={me.other} />}
              <Line label="Total" value={me.points} strong />
            </dl>
          )}
          {!isDay && me && Object.keys(me.byType).length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="What you did">
              {(Object.entries(me.byType) as [ActivityType, number][]).map(([t, n]) => (
                <li key={t} className="rounded-full bg-muted px-3 py-1 text-sm">
                  {ACTIVITY_LABEL[t]}: <strong>{n}</strong>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            You appear with the name on your <Link href="/card" className="underline">Profile</Link>
            {card.name ? "" : ", or as “Attendee” and a short code if you haven’t added one"}.
          </p>
        </section>

        {/* The board */}
        <section aria-labelledby="board-h" className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 id="board-h" className="text-xl font-bold">
            Leaderboard · {name}
          </h2>
          {!data ? (
            <p className="text-muted-foreground">{error || "Loading…"}</p>
          ) : data.rows.length ? (
            <ol className="divide-y">
              {data.rows.map((r) => (
                <li key={`${r.rank}-${r.name}-${r.points}`} className={cn("flex items-center gap-3 py-2.5", r.me && "-mx-2 rounded-xl bg-primary/10 px-2")}>
                  <span className="flex w-8 justify-center font-bold tabular-nums">
                    {r.rank <= 3 ? <Medal aria-hidden className={cn("size-6", r.rank === 1 ? "text-[#b8860b]" : r.rank === 2 ? "text-[#6b7280]" : "text-[#a0522d]")} /> : null}
                    <span className={r.rank <= 3 ? "sr-only" : ""}>{r.rank}</span>
                  </span>
                  <LetterAvatar name={r.name} />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {r.name}
                    {r.me && <span className="ml-2 rounded bg-primary px-1.5 text-xs font-bold text-primary-foreground">You</span>}
                  </span>
                  <span className="font-bold tabular-nums">
                    {r.points} <span className="text-sm font-normal text-muted-foreground">pts</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-2xl border border-dashed p-4 text-muted-foreground">No points {isDay ? "on this day" : ""} yet. Be the first!</p>
          )}
        </section>
      </div>

      {/* Check in */}
      {isDay && (
        <section aria-labelledby="ci-h" className="space-y-3">
          <h2 id="ci-h" className="text-xl font-bold">
            Your sessions on {name}
          </h2>
          {raw?.preview && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Preview: outside the conference dates you can check in to any session in your plan to try it. During CHI, check-in opens 15 minutes before a session.</p>}
          <Status text={status} error={err} />
          {groups.length ? (
            <DayByCategory p={p} groups={groups} canCheckIn={canCheckIn} onCheckIn={checkIn} />
          ) : (
            <p className="text-muted-foreground">
              Nothing planned on this day. Add sessions in <Link href="/plan" className="underline">My plan</Link> and they appear here by category.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1", strong && "border-t pt-2 text-lg font-bold")}>
      <dt className={strong ? "" : "text-muted-foreground"}>{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/** The rules, always visible: three cards and a worked example. */
function HowToEarn({ budget }: { budget: number }) {
  const cards = [
    { icon: CheckCircle2, color: "#2e4ea2", title: "Attend a session", pts: `+${POINTS.session}`, text: "Check in while it’s on. Every session counts the same, on the day it takes place." },
    { icon: Leaf, color: "#1f7a4d", title: "Pace yourself", pts: `+${POINTS.paceBonus} a day`, text: `A bonus for each day whose checked-in sessions use ${budget} energy or less (your daily energy).` },
    { icon: Users, color: "#b5521a", title: "Meet people", pts: "+1 to +3", text: `Question +${POINTS.question}, icebreaker +${POINTS.icebreaker}, meetup +${POINTS.meetupJoin} (host +${POINTS.meetupHost}), accepted meeting +${POINTS.meeting}.` },
  ];
  return (
    <section aria-labelledby="earn-h" className="space-y-3">
      <h2 id="earn-h" className="text-xl font-bold">
        How to earn points
      </h2>
      <ul className="stagger grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <li key={c.title} className="flex gap-3 rounded-2xl border bg-card p-4">
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: c.color }}>
              <c.icon className="size-6" />
            </span>
            <span>
              <span className="flex flex-wrap items-baseline gap-x-2 font-bold">
                {c.title} <span className="rounded-full bg-primary px-2 py-0.5 text-sm text-primary-foreground">{c.pts}</span>
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{c.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="rounded-xl border border-dashed p-3 text-sm">
        <strong>Example:</strong> on Monday you attend 2 paper sessions (2 × {POINTS.session} = {2 * POINTS.session}), stay within your energy (+{POINTS.paceBonus}) and ask a question (+{POINTS.question}): <strong>{2 * POINTS.session + POINTS.paceBonus + POINTS.question} points</strong> for Monday. The whole conference is the sum of your days.
      </p>
    </section>
  );
}
