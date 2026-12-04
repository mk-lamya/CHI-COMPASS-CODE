"use client";
import { useMemo } from "react";
import { CheckCircle2, Clock, MapPin } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { KIND_LABEL, personalCost, traits, type Kind } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import { fmtTime } from "@/lib/format";
import { Btn } from "@/components/ui-bits";
import { cn } from "@/lib/utils";

const ORDER: Kind[] = ["keynote", "talks", "workshop", "posters", "social", "other"];

/** The attendee's sessions on a day (planned or checked in), grouped by category, with points and check-in state. */
export function useDayByCategory(p: Indexed | null, day: string, checkedIn: number[]) {
  const saved = useApp((s) => s.saved);
  const needs = useApp((s) => s.needs);
  return useMemo(() => {
    if (!p) return [];
    const ids = [...new Set([...saved, ...checkedIn])];
    const rows = ids
      .map((id) => p.sessionById.get(id))
      .filter((s): s is NonNullable<typeof s> => !!s && p.dayOf(s.st) === day && traits(s, p).kind !== "break")
      .sort((a, b) => a.st - b.st)
      .map((s) => ({ s, kind: traits(s, p).kind, points: personalCost(s, p, needs).points, done: checkedIn.includes(s.id) }));
    return ORDER.map((kind) => ({ kind, rows: rows.filter((r) => r.kind === kind) })).filter((g) => g.rows.length);
  }, [p, day, saved, checkedIn, needs]);
}

/**
 * "Your day by category": one group per session type (Keynotes, Paper talks, Workshops…) with each session's time,
 * room, energy points and whether it's checked in. With `canCheckIn`, sessions that are on get a Check in button.
 */
export function DayByCategory({
  p,
  groups,
  canCheckIn,
  onCheckIn,
  compact = false,
}: {
  p: Indexed;
  groups: ReturnType<typeof useDayByCategory>;
  canCheckIn?: (s: { st: number; en: number }) => boolean;
  onCheckIn?: (id: number, title: string) => void;
  compact?: boolean;
}) {
  const clock24 = useApp((s) => s.prefs.clock24);
  if (!groups.length) return null;
  return (
    <div className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
      {groups.map((g) => {
        const style = KIND_STYLE[g.kind];
        const Icon = style.icon;
        const pts = g.rows.reduce((n, r) => n + r.points, 0);
        const done = g.rows.filter((r) => r.done).length;
        return (
          <section key={g.kind} aria-label={`${KIND_LABEL[g.kind]}: ${g.rows.length}`} className="overflow-hidden rounded-xl border bg-card">
            <h3 className="flex items-center gap-2 border-b px-4 py-2.5 font-bold">
              <span aria-hidden className={cn("h-5 w-1 rounded-full", style.bar)} />
              <Icon aria-hidden className={cn("size-5", style.text)} />
              <span className="flex-1">{KIND_LABEL[g.kind]}</span>
              <span className="text-sm font-medium text-muted-foreground">
                {g.rows.length} · {pts} energy{done ? ` · ${done} checked in` : ""}
              </span>
            </h3>
            <ul className="divide-y">
              {g.rows.map(({ s, points, done }) => (
                <li key={s.id} className={cn("flex items-start gap-3 px-4", compact ? "py-2" : "py-3")}>
                  <span className="flex-1">
                    <span className={cn("block font-medium", compact && "text-sm")}>{s.n}</span>
                    <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock aria-hidden className="size-3.5" /> {fmtTime(s.st, p.meta.tz, clock24)}
                      </span>
                      {!compact && s.r != null && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin aria-hidden className="size-3.5" /> {p.roomById.get(s.r)?.n}
                        </span>
                      )}
                      <span title="Energy this session costs you (decides the pace bonus)">{points} energy</span>
                    </span>
                  </span>
                  {done ? (
                    <span className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-[var(--ok)]">
                      <CheckCircle2 aria-hidden className="size-5" /> Checked in
                    </span>
                  ) : onCheckIn && canCheckIn?.(s) ? (
                    <Btn variant="outline" onClick={() => onCheckIn(s.id, s.n)} aria-label={`Check in to ${s.n}`}>
                      <CheckCircle2 aria-hidden className="size-5" /> Check in
                    </Btn>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
