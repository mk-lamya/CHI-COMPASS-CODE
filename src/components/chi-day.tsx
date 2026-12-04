"use client";
import { useMemo } from "react";
import { Coffee, Utensils } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { KIND_STYLE } from "@/lib/kind-style";
import { fmtDay, fmtTime } from "@/lib/format";
import { blocksOf, type Block } from "@/lib/day-schedule";
import { cn } from "@/lib/utils";
/** "A day at CHI": the real timetable of a conference day. */
export function ChiDay({ p }: { p: Indexed }) {
  const clock24 = useApp((s) => s.prefs.clock24);
  // The second day is the first one that starts with paper sessions (the first day opens with the plenary)
  const day = p.days[1] ?? p.days[0];
  const blocks = useMemo(() => blocksOf(p.sessionsByDay.get(day) ?? [], p), [p, day]);
  const time = (ms: number) => fmtTime(ms, p.meta.tz, clock24);
  const icon = (b: Block) => (b.rest === "lunch" ? Utensils : b.rest ? Coffee : KIND_STYLE[b.kind].icon);
  if (!blocks.length) return null;
  return (
    <figure className="space-y-4 rounded-2xl border bg-card p-5">
      <figcaption className="block text-xl font-bold">A typical day at CHI</figcaption>
      <div>
      <div role="img" aria-label={blocks.map((b) => `${time(b.st)} ${b.title}`).join(", ")} className="flex h-14 overflow-hidden rounded-xl">
        {blocks.map((b) => {
          const Icon = icon(b);
          return (
            <span key={b.st} style={{ flexGrow: b.en - b.st, flexBasis: 0 }} className={cn("flex min-w-0 items-center justify-center border-r-2 border-card last:border-r-0", KIND_STYLE[b.kind].chip)}>
              <Icon className="size-5" />
            </span>
          );
        })}
      </div>
      <div aria-hidden className="mt-1.5 flex text-xs text-muted-foreground tabular-nums sm:text-sm">
        {blocks.map((b, i) => (
          <span key={b.st} style={{ flexGrow: b.en - b.st, flexBasis: 0 }} className={cn("flex min-w-0 gap-1 whitespace-nowrap", b.rest === "lunch" ? "justify-center" : "justify-between")}>
            <span>{(i === 0 || b.rest === "lunch") && time(b.st)}</span>
            {i === blocks.length - 1 && <span>{time(b.en)}</span>}
          </span>
        ))}
      </div>
      </div>
      <DayHours p={p} time={time} />
    </figure>
  );
}

/** When each conference day starts and ends: the first session's start and the last session's end, from the program. */
function DayHours({ p, time }: { p: Indexed; time: (ms: number) => string }) {
  const rows = useMemo(
    () =>
      p.days.map((d) => {
        const list = p.sessionsByDay.get(d) ?? [];
        return list.length ? { d, st: Math.min(...list.map((s) => s.st)), en: Math.max(...list.map((s) => s.en)) } : null;
      }).filter((r) => r !== null),
    [p]
  );
  if (!rows.length) return null;
  return (
    <section aria-labelledby="day-hours-h" className="space-y-3 border-t pt-4">
      <h3 id="day-hours-h" className="text-lg font-bold">
        When each day starts and ends
      </h3>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {rows.map((r) => {
          const [weekday, date] = fmtDay(r.d, "long").split(", ");
          return (
            <li key={r.d} className="rounded-xl border border-l-4 border-l-primary bg-card p-3 pl-4">
              <span className="block text-xs font-bold tracking-wide text-primary uppercase">{weekday}</span>
              <span className="block text-sm text-muted-foreground">{date}</span>
              <span className="mt-1 block text-lg tabular-nums">
                {time(r.st)}
                <span aria-hidden className="text-muted-foreground"> – </span>
                <span className="sr-only"> to </span>
                {time(r.en)}
                {p.dayOf(r.en) !== r.d && <span className="ml-1 text-sm text-muted-foreground">(next day)</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
