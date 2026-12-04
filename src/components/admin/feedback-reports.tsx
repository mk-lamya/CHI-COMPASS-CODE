"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Eye, Landmark, MessageSquareHeart, RefreshCw, Siren, Star } from "lucide-react";
import { ISSUE_KINDS, LIKED, OVERALL, type DayFeedback, type IssueReport, type ReportStatus } from "@/lib/issues";
import { fmtDay } from "@/lib/format";
import { Btn } from "@/components/ui-bits";
import { cn } from "@/lib/utils";

/** Polls an organiser-only endpoint every `ms` while the tab is open. */
function usePoll<T>(url: string, ms: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status === 401 ? "Sign in again." : `Could not load (${r.status}).`);
      setData(await r.json());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [url]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, ms);
    return () => (clearTimeout(first), clearInterval(t));
  }, [load, ms]);
  return { data, setData, error, load };
}

const Off = ({ what }: { what: string }) => (
  <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
    {what} is turned off for attendees. Turn it on under App controls → Optional features.
  </p>
);

export function FeedbackPanel({ enabled }: { enabled: boolean }) {
  const { data, error, load } = usePoll<DayFeedback[]>("/api/admin/feedback", 30000);
  const days = useMemo(() => {
    const by = new Map<string, DayFeedback[]>();
    (data ?? []).filter((f) => f.day !== OVERALL).forEach((f) => by.set(f.day, [...(by.get(f.day) ?? []), f]));
    return [...by.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, list]) => {
        const liked: Record<string, number> = {};
        list.forEach((f) => f.liked.forEach((l) => (liked[l] = (liked[l] ?? 0) + 1)));
        const pace = { "too-much": 0, right: 0, "too-little": 0 };
        list.forEach((f) => pace[f.pace]++);
        return { day, n: list.length, avg: list.reduce((a, f) => a + f.rating, 0) / list.length, liked, pace, comments: list.filter((f) => f.comment).sort((a, b) => b.at - a.at) };
      });
  }, [data]);

  // Whole-conference answers: average rating, recommendation score (promoters 9–10 minus detractors 0–6), accessibility
  const overall = useMemo(() => {
    const list = (data ?? []).filter((f) => f.day === OVERALL);
    if (!list.length) return null;
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
    const rec = list.map((f) => f.recommend).filter((x): x is number => x != null);
    const nps = rec.length ? Math.round(((rec.filter((x) => x >= 9).length - rec.filter((x) => x <= 6).length) / rec.length) * 100) : null;
    const liked: Record<string, number> = {};
    list.forEach((f) => f.liked.forEach((l) => (liked[l] = (liked[l] ?? 0) + 1)));
    return {
      n: list.length,
      rating: avg(list.map((f) => f.rating)),
      access: avg(list.map((f) => f.access).filter((x): x is number => x != null)),
      nps,
      liked,
      comments: list.filter((f) => f.comment).sort((a, b) => (b.updatedAt ?? b.at) - (a.updatedAt ?? a.at)),
    };
  }, [data]);

  return (
    <section aria-labelledby="fb-h" className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="fb-h" className="flex items-center gap-2 text-2xl font-bold">
          <MessageSquareHeart aria-hidden className="size-6 text-primary" /> Daily feedback
        </h2>
        <Btn variant="outline" onClick={load}>
          <RefreshCw aria-hidden className="size-5" /> Refresh
        </Btn>
      </div>
      {!enabled && <Off what="Daily feedback" />}
      {error && <p role="alert">{error}</p>}
      {data && days.length === 0 && !overall && <p className="text-muted-foreground">No feedback yet.</p>}
      {overall && (
        <article className="space-y-3 rounded-xl border-2 border-primary/40 bg-card p-5">
          <h3 className="text-xl font-bold">Overall experience</h3>
          <dl className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Answers</dt>
              <dd className="text-2xl font-bold">{overall.n}</dd>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Overall rating</dt>
              <dd className="text-2xl font-bold">{overall.rating?.toFixed(1)} <span className="text-base font-normal">/ 5</span></dd>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Recommendation score</dt>
              <dd className="text-2xl font-bold">{overall.nps == null ? "–" : (overall.nps > 0 ? "+" : "") + overall.nps}</dd>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Accessibility</dt>
              <dd className="text-2xl font-bold">{overall.access == null ? "–" : overall.access.toFixed(1)} <span className="text-base font-normal">/ 5</span></dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">Recommendation score: % who answered 9–10 minus % who answered 0–6 (from −100 to +100).</p>
          {Object.keys(overall.liked).length > 0 && (
            <p className="text-sm">
              <b>Worked well: </b>
              {Object.entries(overall.liked)
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => `${LIKED[k] ?? k} (${v})`)
                .join(" · ")}
            </p>
          )}
          {overall.comments.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-bold">What to do differently ({overall.comments.length})</summary>
              <ul className="space-y-2">
                {overall.comments.map((c) => (
                  <li key={c.id} className="rounded-lg border p-3">
                    <span className="mr-2 font-bold">{c.rating}/5</span>
                    {c.comment}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </article>
      )}
      {days.map((d) => (
        <article key={d.day} className="space-y-3 rounded-2xl border bg-card p-5">
          <h3 className="text-xl font-bold">{fmtDay(d.day, "long")}</h3>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Average rating</dt>
              <dd className="flex items-center gap-1 text-2xl font-bold">
                <Star aria-hidden className="size-5" /> {d.avg.toFixed(1)} <span className="text-base font-normal">/ 5</span>
              </dd>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Answers</dt>
              <dd className="text-2xl font-bold">{d.n}</dd>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dt className="text-sm text-muted-foreground">Pace</dt>
              <dd className="text-sm">
                Too much {d.pace["too-much"]} · About right {d.pace.right} · Too little {d.pace["too-little"]}
              </dd>
            </div>
          </dl>
          {Object.keys(d.liked).length > 0 && (
            <p className="text-sm">
              <b>Worked well: </b>
              {Object.entries(d.liked)
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => `${LIKED[k] ?? k} (${v})`)
                .join(" · ")}
            </p>
          )}
          {d.comments.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-bold">Comments ({d.comments.length})</summary>
              <ul className="space-y-2">
                {d.comments.map((c) => (
                  <li key={c.id} className="rounded-lg border p-3">
                    <span className="mr-2 font-bold">{c.rating}/5</span>
                    {c.comment}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </article>
      ))}
    </section>
  );
}

const STATUS: Record<ReportStatus, { label: string; icon: typeof Clock; cls: string }> = {
  open: { label: "Open", icon: Siren, cls: "border-[var(--warn)] text-[var(--warn)]" },
  acknowledged: { label: "On it", icon: Eye, cls: "border-primary text-primary" },
  resolved: { label: "Resolved", icon: CheckCircle2, cls: "border-[var(--ok)] text-[var(--ok)]" },
};

export function ReportsPanel({ enabled, guard, reset }: { enabled: boolean; guard: (what: string, run: () => void) => void; reset: () => void }) {
  const { data, setData, error, load } = usePoll<IssueReport[]>("/api/admin/reports", 15000);
  const [status, setStatus] = useState("");
  const [show, setShow] = useState<"active" | "resolved" | "all">("active");
  const list = (data ?? []).filter((r) => show === "all" || (show === "resolved" ? r.status === "resolved" : r.status !== "resolved"));
  const counts = { active: (data ?? []).filter((r) => r.status !== "resolved").length, resolved: (data ?? []).filter((r) => r.status === "resolved").length, all: (data ?? []).length };
  const open = (data ?? []).filter((r) => r.status === "open").length;

  const mark = (r: IssueReport, s: ReportStatus) =>
    guard(`mark the ${r.room} report as ${STATUS[s].label.toLowerCase()}`, async () => {
      setStatus("Saving…");
      const res = await fetch("/api/admin/reports", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, status: s }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        setData(j);
        setStatus(`Report for ${r.room} marked ${STATUS[s].label.toLowerCase()}.${s === "open" ? "" : " The attendee is notified."}`);
      } else {
        if (j.stepUp) reset();
        setStatus(j.error ?? "Could not save.");
      }
    });

  return (
    <section aria-labelledby="rp-h" className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="rp-h" className="flex items-center gap-2 text-2xl font-bold">
          <Siren aria-hidden className="size-6 text-primary" /> Room reports {open > 0 && <span className="rounded-full bg-[var(--warn)] px-3 py-0.5 text-base text-white">{open} open</span>}
        </h2>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Which reports to show" className="inline-flex gap-1 rounded-full border bg-card p-1">
            {([["active", "Not solved"], ["resolved", "Solved"], ["all", "All"]] as const).map(([v, text]) => (
              <button key={v} type="button" aria-pressed={show === v} onClick={() => setShow(v)} className={cn("min-h-11 rounded-full px-4 font-medium", show === v ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                {text} ({counts[v]})
              </button>
            ))}
          </div>
          <Btn variant="outline" onClick={load}>
            <RefreshCw aria-hidden className="size-5" /> Refresh
          </Btn>
        </div>
      </div>
      <p className="text-muted-foreground">New reports appear here within 15 seconds, and every verified organizer also gets an email. When you acknowledge or resolve one, the attendee who reported it gets a notification on their phone.</p>
      {!enabled && <Off what="Report a problem" />}
      {error && <p role="alert">{error}</p>}
      {data && list.length === 0 && <p className="text-muted-foreground">{show === "active" ? "Nothing to solve." : show === "resolved" ? "Nothing solved yet." : "No reports."}</p>}
      <ul className="space-y-3">
        {list.map((r) => {
          const st = STATUS[r.status];
          return (
            <li key={r.id} className="space-y-2 rounded-2xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center gap-1 rounded-full border-2 px-3 py-0.5 text-sm font-bold", st.cls)}>
                  <st.icon aria-hidden className="size-4" /> {st.label}
                </span>
                <b className="text-lg">{r.room}</b>
                <span>· {ISSUE_KINDS[r.kind] ?? r.kind}</span>
                <span className="ml-auto text-sm text-muted-foreground">{new Date(r.at).toLocaleString("en-US")}</span>
              </div>
              {r.details && <p>{r.details}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                {r.status === "open" && (
                  <Btn variant="outline" onClick={() => mark(r, "acknowledged")}>
                    <Eye aria-hidden className="size-5" /> Acknowledge<span className="sr-only"> report for {r.room}</span>
                  </Btn>
                )}
                {r.status !== "resolved" ? (
                  <Btn variant="outline" onClick={() => mark(r, "resolved")}>
                    <CheckCircle2 aria-hidden className="size-5" /> Resolve<span className="sr-only"> report for {r.room}</span>
                  </Btn>
                ) : (
                  <Btn variant="ghost" onClick={() => mark(r, "open")}>
                    Reopen<span className="sr-only"> report for {r.room}</span>
                  </Btn>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p role="status" className="font-medium empty:hidden">
        {status}
      </p>
    </section>
  );
}

type OutingRow = { id: string; place: string; day: string; time: string; meet: string; note: string; max: number; people: string[]; createdAt: number };

/** The conference chair: see every city outing (view only; outings are run by attendees and can't be removed here). */
export function OutingsPanel({ enabled }: { enabled: boolean }) {
  const { data, error, load } = usePoll<OutingRow[]>("/api/admin/outings", 30000);
  const people = (data ?? []).reduce((a, o) => a + o.people.length, 0);
  return (
    <section aria-labelledby="out-h" className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="out-h" className="flex items-center gap-2 text-2xl font-bold">
          <Landmark aria-hidden className="size-6 text-primary" /> City outings
        </h2>
        <Btn variant="outline" onClick={load}>
          <RefreshCw aria-hidden className="size-5" /> Refresh
        </Btn>
      </div>
      <p className="text-muted-foreground">
        {data ? `${data.length} outings, ${people} attendees going.` : ""} Contact notes stay private to each group and are not shown here. This list is view only.
      </p>
      {!enabled && <Off what="City outings" />}
      {error && <p role="alert">{error}</p>}
      {data && data.length === 0 && <p className="text-muted-foreground">No outings yet.</p>}
      <ul className="space-y-3">
        {(data ?? []).map((o) => (
          <li key={o.id} className="space-y-2 rounded-2xl border bg-card p-4">
            <p className="text-lg font-bold">{o.place}</p>
            <p className="text-sm">
              {fmtDay(o.day, "long")}, {o.time} · Meet: {o.meet} · {o.people.length}/{o.max} going
            </p>
            {o.note && <p className="text-sm">“{o.note}”</p>}
            <p className="text-sm text-muted-foreground">Group: {o.people.join(", ")}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
