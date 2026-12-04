"use client";
import { Armchair, ArrowRightLeft, Ban, BookmarkCheck, Clock, BookmarkPlus, ExternalLink, FileText, Footprints, MapPin, MessageSquareText, Users, Zap } from "lucide-react";
import { CROWD_SHORT, KIND_LABEL, dailyBudget, personalCost, plannedOnDay, traits } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import { authorLine, fmtDuration, fmtTime } from "@/lib/format";
import type { Indexed } from "@/lib/programme";
import { useAdmin, useApp } from "@/lib/store";
import Link from "next/link";
import type { Session } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CalendarMenu } from "./calendar-menu";

export function TopicChips({ ids, p, highlight, max = 3 }: { ids: string[]; p: Indexed; highlight?: Set<string>; max?: number }) {
  if (!ids.length) return null;
  const shown = ids.slice(0, max);
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Topics">
      {shown.map((id) => {
        const t = p.topicById.get(id);
        if (!t) return null;
        const on = highlight?.has(id);
        return (
          <li
            key={id}
            className={cn(
              "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
              on ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/80"
            )}
          >
            {t.label}
            {on && <span className="sr-only"> (matches your interests)</span>}
          </li>
        );
      })}
      {ids.length > max && <li className="rounded-md bg-muted px-2 py-0.5 text-xs">+{ids.length - max} more</li>}
    </ul>
  );
}

/** Small bar meter: n filled out of `of`. Decorative, callers provide the accessible text. */
export function Level({ n, of }: { n: number; of: number }) {
  return (
    <span className="flex items-end gap-0.5" aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn("w-1.5 rounded-sm", i < n ? "bg-current" : "bg-current opacity-20")} style={{ height: 6 + i * 3 }} />
      ))}
    </span>
  );
}

/** What to expect, in plain words: the energy it uses, how busy the room is, and whether you sit or stand. */
export function Traits({ s, p }: { s: Session; p: Indexed }) {
  const t = traits(s, p);
  const { needs, saved } = useApp();
  const pill = "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium";
  const points = personalCost(s, p).points;
  const budget = dailyBudget(needs);
  const left = budget - plannedOnDay(p.dayOf(s.st), saved, p, needs, s.id) - points;
  const over = points > 0 && left < 0;
  const crowdN = t.crowd === "calm" ? 1 : t.crowd === "moderate" ? 2 : 3;
  const crowdClash = needs.avoidCrowds && t.crowd === "busy";
  const standClash = needs.avoidStanding && t.standing;
  const clash = "border-[var(--warn)] text-[var(--warn)]";
  return (
    <ul className="flex flex-wrap gap-2" aria-label="What to expect">
      <li className={cn(pill, over && "border-[var(--ok)] font-bold text-[var(--ok)]")} title={`Uses ${points} of your ${budget} energy a day${over ? ": a bonus on top of that day’s goal" : ""}`}>
        <Zap aria-hidden className="size-4" />
        <span>{points === 0 ? "No energy" : `Energy ${points}`}</span>
        {over && <span>· bonus</span>}
      </li>
      <li className={cn(pill, crowdClash && clash)} title={crowdClash ? "You prefer calm rooms" : "Our estimate, from the session type and the size of the room"}>
        <Users aria-hidden className="size-4" />
        <Level n={crowdN} of={3} />
        {CROWD_SHORT[t.crowd]}
        {crowdClash && <span className="sr-only">, and you prefer calm rooms</span>}
      </li>
      <li className={cn(pill, standClash && clash)} title={standClash ? "You asked to avoid standing" : undefined}>
        {t.standing ? <Footprints aria-hidden className="size-4" /> : <Armchair aria-hidden className="size-4" />}
        {t.standing ? "You stand" : "You sit"}
        {standClash && <span className="sr-only">, and you asked to avoid standing</span>}
      </li>
    </ul>
  );
}

/** What changed since the program was published: cancelled (and why), moved room, new time. Text and icon, not colour alone. */
function SessionChanges({ s, p }: { s: Session; p: Indexed }) {
  const x = s.x!;
  const from = x.movedFrom != null ? p.roomById.get(x.movedFrom)?.n : undefined;
  const notes = [
    x.cancelled && { icon: Ban, text: `Cancelled${x.why ? `: ${x.why}` : ""}` },
    x.movedFrom != null && { icon: ArrowRightLeft, text: from ? `Room changed (was ${from})` : "Room changed" },
    x.rescheduled && { icon: Clock, text: x.rescheduled > 1 ? `Time changed ${x.rescheduled} times` : "Time changed" },
  ].filter(Boolean) as { icon: typeof Ban; text: string }[];
  return (
    <ul className="flex flex-wrap gap-1.5">
      {notes.map(({ icon: I, text }) => (
        <li key={text} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--warn)] px-2.5 py-0.5 text-sm font-bold text-[var(--warn)]">
          <I aria-hidden className="size-4 shrink-0" /> {text}
        </li>
      ))}
    </ul>
  );
}

export function SessionCard({
  s,
  p,
  reason,
  headingLevel = 3,
  compact = false,
  onAdded,
}: {
  s: Session;
  p: Indexed;
  reason?: string;
  headingLevel?: 2 | 3 | 4;
  compact?: boolean;
  /** called after the session is added to the plan (e.g. the chat closes and opens My plan) */
  onAdded?: (s: Session) => void;
}) {
  const { saved, toggleSaved, interests, prefs } = useApp();
  const isSaved = saved.includes(s.id);
  const t = traits(s, p);
  const style = KIND_STYLE[t.kind];
  const Icon = style.icon;
  const room = s.r != null ? p.roomById.get(s.r) : undefined;
  const canReport = useAdmin((a) => a.features?.reportIssue);
  const canAsk = useAdmin((a) => a.features?.qa);
  const H = `h${headingLevel}` as "h2";
  const mine = new Set(interests);
  const contents = s.c.map((id) => p.contentById.get(id)).filter((c) => !!c);

  return (
    <article data-ui="session-card" className="card-surface flex h-full flex-col rounded-xl border bg-card text-card-foreground">
      <div className={cn("h-1 rounded-t-xl", style.bar)} aria-hidden />
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <span className={cn("inline-flex items-center gap-1.5 font-bold", style.text)}>
            <Icon aria-hidden className="size-4" />
            {KIND_LABEL[t.kind]}
          </span>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="font-bold tabular-nums">
            {fmtTime(s.st, p.meta.tz, prefs.clock24)}–{fmtTime(s.en, p.meta.tz, prefs.clock24)}
          </span>
          <span className="text-muted-foreground">({fmtDuration(t.minutes)})</span>
        </p>
        <H className="text-lg leading-snug font-bold">{s.n}</H>
        {s.x && <SessionChanges s={s} p={p} />}

        {room && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin aria-hidden className="size-4 shrink-0" />
            {room.n}
            {canReport && (
              <Link href={`/report?room=${encodeURIComponent(room.n)}`} className="ml-2 inline-flex min-h-11 items-center underline">
                Report a problem<span className="sr-only"> in {room.n}</span>
              </Link>
            )}
          </p>
        )}
        {reason && <p className="border-l-[3px] border-[#f4b32b] pl-2.5 text-sm font-medium">{reason}</p>}
        <TopicChips ids={s.tp} p={p} highlight={mine} />
        {!compact && <Traits s={s} p={p} />}

        {!compact && contents.length > 0 && (
          <details>
            <summary className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <FileText aria-hidden className="size-4" />
              {contents.length} {contents.length === 1 ? "paper" : "papers"}
            </summary>
            <ul className="mt-2 space-y-4">
              {contents.map((c) => (
                <li key={c.id} className="space-y-1">
                  <p className="font-bold">{c.t}</p>
                  {c.a.length > 0 && <p className="text-sm text-muted-foreground">{authorLine(c.a)}</p>}
                  {prefs.plain && c.sum && (
                    <p className="text-sm">
                      <span className="font-bold">In short: </span>
                      {c.sum}
                    </p>
                  )}
                  {c.ab && (
                    <details>
                      <summary className="min-h-11 py-2 text-sm text-primary">Abstract</summary>
                      <p className="text-sm leading-relaxed">{c.ab}</p>
                    </details>
                  )}
                  {c.doi && (
                    <a href={c.doi} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary underline">
                      ACM Digital Library <ExternalLink aria-hidden className="size-4" />
                      <span className="sr-only">(opens in new tab)</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
          <button
            onClick={() => {
              toggleSaved(s.id);
              if (!isSaved) onAdded?.(s);
            }}
            aria-pressed={isSaved}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-bold transition-colors",
              isSaved ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
            )}
          >
            {isSaved ? <BookmarkCheck aria-hidden className="size-4" /> : <BookmarkPlus aria-hidden className="size-4" />}
            {isSaved ? "In my plan" : "Add to my plan"}
            <span className="sr-only">: {s.n}</span>
          </button>
          <CalendarMenu s={s} p={p} />
          {canAsk && t.kind !== "break" && (
            <Link href={`/qa?s=${s.id}`} aria-label={`Q&A: ask a question about ${s.n}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-bold hover:bg-muted">
              <MessageSquareText aria-hidden className="size-4" /> Q&amp;A
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
