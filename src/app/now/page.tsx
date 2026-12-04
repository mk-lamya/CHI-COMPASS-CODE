"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Info, Radio } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { traits, type Kind } from "@/lib/energy";
import { fmtDay, fmtTime } from "@/lib/format";
import type { Session } from "@/lib/types";
import { useHydrated } from "@/components/providers";
import { useNow } from "@/components/connect/common";
import { KindFilter } from "@/components/kind-filter";
import { KindGroup } from "@/components/kind-group";
import { Loading, PageTitle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { cn } from "@/lib/utils";

const KINDS: Kind[] = ["keynote", "talks", "workshop", "posters", "social", "other", "break"];

/** What's on now, and what starts next, by category. Updates every minute. */
export default function NowPage() {
  const ready = useHydrated();
  const { data: p, error } = useProgramme();
  if (!ready || !p) return <Loading error={error} />;
  return (
    <div className="w-full">
      <PageTitle title="What’s on now" intro="Every session happening right now, and what starts next." icon={Radio} />
      <PageBanner id="tab-explore" alt="Researchers talking in front of posters at a poster session" />
      <Now />
    </div>
  );
}

function Now() {
  const { data: p } = useProgramme();
  const clock24 = useApp((s) => s.prefs.clock24);
  const saved = useApp((s) => s.saved);
  const [tab, setTab] = useState<"now" | "next">("now");
  const [picked, setPicked] = useState<Kind[]>([]);
  const real = useNow(60000);
  const view = useMemo(() => {
    if (!p) return null;
    const during = !!p.meta.start && !!p.meta.end && real >= p.meta.start && real < p.meta.end + 86400000;
    let t = real;
    if (!during) {
      // Outside the conference: the same time of day on the first conference day, so the page can be tried out
      const hm = (ms: number) => {
        const [h, m] = fmtTime(ms, p.meta.tz, true).split(":").map(Number);
        return (h * 60 + m) * 60000;
      };
      const s0 = p.sessionsByDay.get(p.days[0])?.[0];
      if (s0) t = s0.st - hm(s0.st) + hm(real);
    }
    const all = [...p.sessions].sort((a, b) => a.st - b.st);
    const on = all.filter((s) => s.st <= t && s.en > t);
    const nextAt = all.find((s) => s.st > t)?.st;
    const next = nextAt ? all.filter((s) => s.st === nextAt) : [];
    return { during, t, on, next, nextAt };
  }, [p, real]);
  if (!p || !view) return null;
  const day = (ms: number) => fmtDay(p.dayOf(ms), "long");
  const time = (ms: number) => fmtTime(ms, p.meta.tz, clock24);
  // Nothing on right now: show what's next straight away
  const show = tab === "now" && !view.on.length ? "next" : tab;
  const rows: Session[] = show === "now" ? view.on : view.next;
  const here = KINDS.filter((k) => rows.some((s) => traits(s, p).kind === k));
  const counts = Object.fromEntries(here.map((k) => [k, rows.filter((s) => traits(s, p).kind === k).length])) as Partial<Record<Kind, number>>;
  // A chosen type that isn't on at this time is left out; if none of them is on, everything shows
  const chosen = picked.filter((k) => here.includes(k));
  const mine = rows.filter((s) => saved.includes(s.id)).length;
  return (
    <div className="space-y-5">
      {!view.during && (
        <p className="flex items-start gap-2 rounded-xl border border-dashed p-3 text-sm">
          <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          <span>
            CHI isn’t on right now. As a preview, this shows <strong>{day(view.t)}</strong> at {time(view.t)}.
          </span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Show" className="inline-flex gap-1 rounded-full border bg-card p-1">
          {(
            [
              ["now", `On now (${view.on.length})`],
              ["next", `Next${view.nextAt ? `: ${time(view.nextAt)}` : ""}`],
            ] as const
          ).map(([id, text]) => (
            <button key={id} type="button" aria-pressed={show === id} disabled={id === "now" && !view.on.length} onClick={() => setTab(id)} className={cn("min-h-11 rounded-full px-5 font-bold disabled:opacity-60", show === id ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
              {text}
            </button>
          ))}
        </div>
        {here.length > 1 && <KindFilter kinds={here} counts={counts} value={chosen} onChange={setPicked} />}
        <p role="status" className="text-muted-foreground">
          {show === "now" ? `${day(view.t)}, ${time(view.t)}` : view.nextAt ? `${view.on.length ? "" : "Nothing on right now. "}Next: ${day(view.nextAt)}, ${time(view.nextAt)}` : "The conference is over. See you next year!"}
          {mine ? ` · ${mine} in your plan` : ""}
        </p>
      </div>
      <div className="space-y-6">
        {here
          .filter((k) => !chosen.length || chosen.includes(k))
          .map((k) => ({ k, list: rows.filter((s) => traits(s, p).kind === k) }))
          .map((g) => (
            <KindGroup key={`${show}-${g.k}`} kind={g.k} rows={g.list} p={p} limit={chosen.length ? 12 : 3} />
          ))}
      </div>
      <Link href="/plan" className="inline-flex min-h-11 items-center gap-2 font-bold text-primary">
        <CalendarClock aria-hidden className="size-5" /> My plan <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}
