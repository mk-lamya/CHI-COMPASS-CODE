"use client";
import { useEffect, useMemo, useState } from "react";
import { Captions, FlaskConical, Users } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import { ACCESS_NEEDS, countText, type AccessNeedId, type AccessTotals, type Count } from "@/lib/access";
import { forecastDay, type Attendee } from "@/lib/demo";
import { fmtDay, fmtTime } from "@/lib/format";
import { DayPicker } from "@/components/ui-bits";
import { cn } from "@/lib/utils";

/** Access needs: what attendees chose to share (anonymous totals), or demo numbers to show how the tab works. */
export function AccessPanel({ p, people, day, setDay }: { p: Indexed; people: Attendee[]; day: string; setDay: (d: string) => void }) {
  const [data, setData] = useState<AccessTotals | null>(null);
  const [error, setError] = useState("");
  const [source, setSource] = useState<"real" | "demo" | null>(null);
  const [need, setNeed] = useState<AccessNeedId>("captions");
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch("/api/admin/access", { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw new Error(r.status === 401 ? "Sign in again." : `Could not load (${r.status}).`);
          const d = (await r.json()) as AccessTotals;
          if (!live) return;
          setData(d);
          setError("");
        })
        .catch((e: Error) => live && setError(e.message));
    load();
    const t = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  // Until someone shares, the demo numbers show what the tab is for (and say so)
  const show = source ?? (data && data.people !== 0 ? "real" : "demo");
  const demoNeeds = useMemo(() => Object.fromEntries(ACCESS_NEEDS.map((n) => [n.id, people.filter((a) => a.needs.includes(n.id)).length])) as Record<AccessNeedId, number>, [people]);
  const demoSessions = useMemo(() => {
    if (show !== "demo") return [];
    return forecastDay(day, people.filter((a) => a.needs.includes(need)), p).map((f) => ({ id: f.s.id, n: f.expected as Count })).filter((x) => x.n !== 0).sort((a, b) => Number(b.n) - Number(a.n)).slice(0, 10);
  }, [show, day, people, need, p]);
  const needs = show === "real" ? data?.needs : demoNeeds;
  const rows = show === "real" ? (data?.sessions[need] ?? []).filter((x) => { const s = p.sessionById.get(x.id); return s && p.dayOf(s.st) === day; }) : demoSessions;
  const max = Math.max(1, ...ACCESS_NEEDS.map((n) => (typeof needs?.[n.id] === "number" ? (needs[n.id] as number) : 2)));
  const label = ACCESS_NEEDS.find((n) => n.id === need)!.label;

  return (
    <div className="max-w-5xl space-y-8">
      <div className="space-y-3 rounded-2xl border bg-card p-4">
        <p className="max-w-prose">
          <strong>What this is for:</strong> seeing what attendees need and in which sessions, so captions, interpreters, seating and quiet spaces are ready in time. Attendees choose their needs in <strong>Profile → Access needs</strong> and decide whether to share them.
        </p>
        <div role="group" aria-label="Which numbers to show" className="inline-flex flex-wrap gap-1 rounded-full border bg-background p-1">
          {(
            [
              ["real", "Shared by attendees", Users],
              ["demo", "Demo data", FlaskConical],
            ] as const
          ).map(([id, text, Icon]) => (
            <button key={id} type="button" aria-pressed={show === id} onClick={() => setSource(id)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium", show === id ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
              <Icon aria-hidden className="size-4" /> {text}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm">
          {show === "demo" ? (
            <>
              <strong>Demo data:</strong> {people.length.toLocaleString("en-US")} invented attendees, not real people.{data?.people === 0 ? " Nobody has shared their needs yet." : ""}
            </>
          ) : data ? (
            <>
              <strong>{data.people === 0 ? "Nobody" : data.people === "few" ? "Fewer than 5 people" : `${countText(data.people)} people`}</strong> {data.people === 0 ? "has shared their needs yet" : "share their needs"}. Totals only: no names, and counts of 1 to 4 appear as “fewer than 5”. People who don’t share are not counted, so the real need is higher.
            </>
          ) : (
            error || "Loading…"
          )}
        </p>
      </div>

      <section aria-labelledby="needs-h" className="space-y-3">
        <h2 id="needs-h" className="text-2xl font-bold">
          Access needs{show === "demo" ? " (demo)" : ""}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACCESS_NEEDS.map((n) => {
            const c: Count = needs?.[n.id] ?? 0;
            return (
              <li key={n.id} className="rounded-xl border bg-card p-4">
                <p className="font-medium">{n.label}</p>
                <p className={cn("font-bold", c === "few" ? "text-lg" : "text-2xl")}>{c === "few" ? "Fewer than 5" : countText(c)}</p>
                <div className="mt-2 h-2 rounded-full bg-muted" aria-hidden>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${c === 0 ? 0 : Math.max(4, ((c === "few" ? 2 : c) / max) * 100)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="acc-s-h" className="space-y-3">
        <h2 id="acc-s-h" className="flex flex-wrap items-center gap-2 text-2xl font-bold">
          <Captions aria-hidden className="size-6 text-primary" /> Where to prepare first: {fmtDay(day, "long")}
        </h2>
        <DayPicker days={p.days} value={day} onChange={setDay} />
        <div className="max-w-sm">
          <label htmlFor="acc-need" className="mb-1 block font-bold">
            Need
          </label>
          <select id="acc-need" value={need} onChange={(e) => setNeed(e.target.value as AccessNeedId)} className="min-h-11 w-full rounded-lg border-2 bg-background px-3">
            {ACCESS_NEEDS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </div>
        <p className="text-muted-foreground">{show === "real" ? `Sessions in the plans of people who share this need.` : "Expected attendance of the invented attendees with this need."}</p>
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-muted-foreground">No session on this day yet.</p>
        ) : (
          <ol className="space-y-2">
            {rows.slice(0, 30).map((x, i) => {
              const s = p.sessionById.get(x.id)!;
              return (
                <li key={x.id} className="flex items-start gap-3 rounded-lg border bg-card p-3">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{s.n}</span>
                    <span className="text-sm text-muted-foreground">
                      {fmtTime(s.st, p.meta.tz)}
                      {s.r != null ? ` · ${p.roomById.get(s.r)?.n ?? ""}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right font-bold">
                    {x.n === "few" ? "Fewer than 5" : countText(x.n)} <span className="sr-only">people need {label}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
