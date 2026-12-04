"use client";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowBigUp, ArrowLeft, CheckCircle2, ChevronDown, MessageSquareText, MessagesSquare, MonitorPlay, Search, Trash2 } from "lucide-react";
import { useProgramme, type Indexed } from "@/lib/programme";
import { useAdmin, useApp } from "@/lib/store";
import { fmtDay, fmtTime } from "@/lib/format";
import { KIND_LABEL, traits, type Kind } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";

const KIND_ORDER: Kind[] = ["keynote", "talks", "workshop", "posters", "social", "other"];
import type { QaQuestion } from "@/lib/social";
import type { Session } from "@/lib/types";
import { Btn, DayPicker, Loading } from "@/components/ui-bits";
import { FeaturePage, Status, api, field, label, useLive, useNow } from "@/components/connect/common";
import { nameReady } from "@/components/card-fields";
import { cn } from "@/lib/utils";

/**
 * Live Q&A: questions for a session, upvoted by the audience. /qa?s=<id> for one session;
 * /qa?s=<id>&present=1 is a large-text view for the session chair to project.
 */
export default function QaPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Qa />
    </Suspense>
  );
}

function Qa() {
  const sp = useSearchParams();
  const s = Number(sp.get("s")) || null;
  const present = sp.get("present") === "1";
  const { data: p, error } = useProgramme();
  if (!p) return <Loading error={error} />;
  const session = s ? p.sessionById.get(s) : undefined;
  return (
    <FeaturePage feature="qa" banner={["tab-qa", "An audience seated in a conference auditorium"]} title={present && session ? "Audience questions" : "Live Q&A"} intro={session ? "Ask a question and upvote the ones you want answered. The chair sees the most popular first." : "Each day has its own Q&A. Pick a day, then a session, to ask questions and upvote others."} icon={MessageSquareText}>
      {session ? <SessionQa p={p} id={session.id} present={present} /> : <DayQa p={p} />}
    </FeaturePage>
  );
}

/** Each conference day has its own Q&A: its questions, what's on, your sessions, and all of its sessions by category. */
function DayQa({ p }: { p: Indexed }) {
  const router = useRouter();
  const sp = useSearchParams();
  const { saved, prefs } = useApp();
  const [q, setQ] = useState("");
  const now = useNow();
  const asked = sp.get("day") ?? "";
  const today = p.dayOf(now);
  const day = p.days.includes(asked) ? asked : p.days.includes(today) ? today : p.days[0];
  const { data, error, load } = useLive<QaQuestion[]>(`/api/qa?day=${day}`, 8000);
  // While another day is loading, the previous one's questions are not shown under its name
  const dayIds = useMemo(() => new Set((p.sessionsByDay.get(day) ?? []).map((s) => s.id)), [p, day]);
  const questions = useMemo(() => (data ?? []).filter((x) => dayIds.has(x.s)), [data, dayIds]);
  const count = useMemo(() => {
    const c = new Map<number, number>();
    questions.forEach((x) => c.set(x.s, (c.get(x.s) ?? 0) + 1));
    return c;
  }, [questions]);
  const all = useMemo(() => (p.sessionsByDay.get(day) ?? []).filter((s) => traits(s, p).kind !== "break").sort((x, y) => x.st - y.st), [p, day]);
  const onNow = all.filter((s) => s.st - 15 * 60000 <= now && now <= s.en);
  const mine = all.filter((s) => saved.includes(s.id));
  const needle = q.trim().toLowerCase();
  const found = needle.length > 2 ? all.filter((s) => s.n.toLowerCase().includes(needle)) : [];
  const name = fmtDay(day, "long");
  // Each list is split by category (Keynotes, Paper talks, Workshops…), each in its own coloured box
  const groupsOf = (items: Session[]) => KIND_ORDER.map((k) => ({ k, rows: items.filter((x) => traits(x, p).kind === k) })).filter((g) => g.rows.length);
  const rows = (items: Session[], k: Kind) => (
    <ul className="divide-y">
      {items.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => router.push(`/qa?s=${s.id}`)} className="group flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted">
            <span aria-hidden className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", KIND_STYLE[k].bar)} />
            <span className="flex-1">
              <span className="block font-medium group-hover:text-primary">{s.n}</span>
              <span className="text-sm text-muted-foreground">
                {fmtTime(s.st, p.meta.tz, prefs.clock24)}
                {s.r != null ? ` · ${p.roomById.get(s.r)?.n}` : ""}
              </span>
            </span>
            {count.get(s.id) ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-sm font-bold text-primary-foreground">
                <MessageSquareText aria-hidden className="size-4" /> {count.get(s.id)}
                <span className="sr-only"> {count.get(s.id) === 1 ? "question" : "questions"}</span>
              </span>
            ) : (
              <MessageSquareText aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground group-hover:text-primary" />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
  const list = (title: string, items: Session[]) =>
    items.length > 0 && (
      <section className="space-y-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <div className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {groupsOf(items).map(({ k, rows: r }) => {
            const st = KIND_STYLE[k];
            return (
              <section key={k} aria-label={`${KIND_LABEL[k]} (${r.length})`} className="overflow-hidden rounded-2xl border bg-card">
                <h3 className={cn("flex items-center gap-2 px-4 py-2.5 font-bold", st.chip)}>
                  <st.icon aria-hidden className="size-5" />
                  <span className="flex-1">{KIND_LABEL[k]}</span>
                  <span className="text-sm font-medium">{r.length}</span>
                </h3>
                {rows(r, k)}
              </section>
            );
          })}
        </div>
      </section>
    );
  return (
    <div className="space-y-6">
      <DayPicker days={p.days} value={day} onChange={(d) => (setQ(""), router.replace(`/qa?day=${d}`, { scroll: false }))} />
      <DayQuestions key={day} p={p} name={name} list={data ? questions : null} error={error} reload={load} />
      <div className="max-w-md">
        <label htmlFor="qa-find" className={label}>
          Find a session on {name}
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <input id="qa-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Session title" className={cn(field, "pl-10")} />
        </div>
        {needle.length > 2 && !found.length && <p className="mt-2 text-muted-foreground">No session with that title on {name}.</p>}
      </div>
      {list("Search results", found)}
      {list("On now", onNow)}
      {list("From your plan", mine)}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">All sessions on {name}</h2>
        <div className="space-y-2">
          {groupsOf(all).map(({ k, rows: r }) => {
            const st = KIND_STYLE[k];
            return (
              <details key={`${day}-${k}`} className="group overflow-hidden rounded-2xl border bg-card">
                <summary className={cn("flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-bold [&::-webkit-details-marker]:hidden", st.chip)}>
                  <st.icon aria-hidden className="size-5" />
                  <span className="flex-1">{KIND_LABEL[k]}</span>
                  <span className="text-sm font-medium">{r.length}</span>
                  <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
                </summary>
                {rows(r, k)}
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** The day's questions, the most upvoted first, whichever session they were asked in. */
function DayQuestions({ p, name, list, error, reload }: { p: Indexed; name: string; list: QaQuestion[] | null; error: string; reload: () => Promise<void> }) {
  const [all, setAll] = useState(false);
  const [err, setErr] = useState("");
  const vote = async (q: QaQuestion) => {
    setErr("");
    try {
      await api("/api/qa", "PATCH", { id: q.id, action: q.voted ? "unvote" : "vote" });
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <section aria-labelledby="day-q-h" className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 id="day-q-h" className="text-xl font-bold">
        Questions on {name} {list ? `(${list.length})` : ""}
      </h2>
      <Status error={err || error} />
      {!list ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground">No questions on this day yet. Pick one of its sessions below and ask the first one.</p>
      ) : (
        <ul className="space-y-2">
          {(all ? list : list.slice(0, 5)).map((q) => (
            <li key={q.id} className="flex items-start gap-3 rounded-xl border bg-background p-3">
              <button
                type="button"
                aria-pressed={q.voted}
                disabled={q.mine}
                onClick={() => vote(q)}
                aria-label={`${q.voted ? "Remove your upvote" : "Upvote"}: ${q.text}. ${q.votes} ${q.votes === 1 ? "vote" : "votes"}`}
                className={cn("flex min-h-11 min-w-14 flex-col items-center justify-center rounded-lg border-2 px-2", q.voted ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted", q.mine && "border-dashed")}
              >
                <ArrowBigUp aria-hidden className="size-5" />
                <span className="font-bold tabular-nums">{q.votes}</span>
              </button>
              <span className="min-w-0 flex-1">
                <span className="block">{q.text}</span>
                <span className="block text-sm text-muted-foreground">
                  {q.name || "Anonymous"}
                  {q.mine ? " · your question" : ""}
                  {q.answered ? " · answered" : ""}
                </span>
                <Link href={`/qa?s=${q.s}`} className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline-offset-4 hover:underline">
                  {p.sessionById.get(q.s)?.n}
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
      {list && list.length > 5 && (
        <Btn variant="outline" className="rounded-full" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${list.length} questions`}
        </Btn>
      )}
    </section>
  );
}

function SessionQa({ p, id, present }: { p: Indexed; id: number; present: boolean }) {
  const s = p.sessionById.get(id)!;
  const { card, prefs } = useApp();
  const { data, setData, error } = useLive<QaQuestion[]>(`/api/qa?s=${id}`, 5000);
  const chat = useAdmin((x) => x.features?.chat);
  const [text, setText] = useState("");
  const [showName, setShowName] = useState(false);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const run = async (method: "POST" | "PATCH", body: object, done: string) => {
    setErr("");
    try {
      setData(await api<QaQuestion[]>("/api/qa", method, body));
      setStatus(done);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const where = `${fmtDay(p.dayOf(s.st), "long")} · ${fmtTime(s.st, p.meta.tz, prefs.clock24)}–${fmtTime(s.en, p.meta.tz, prefs.clock24)}${s.r != null ? ` · ${p.roomById.get(s.r)?.n}` : ""}`;

  if (present)
    return (
      <div className="space-y-4">
        <p className="text-2xl font-bold">{s.n}</p>
        <ol className="space-y-3" aria-live="polite">
          {(data ?? []).filter((q) => !q.answered).slice(0, 8).map((q) => (
            <li key={q.id} className="flex items-start gap-4 rounded-2xl border bg-card p-5">
              <span className="flex min-w-16 flex-col items-center rounded-xl bg-primary/10 px-3 py-2 text-primary">
                <ArrowBigUp aria-hidden className="size-7" />
                <span className="text-2xl font-bold tabular-nums">{q.votes}</span>
                <span className="sr-only">votes</span>
              </span>
              <span className="text-2xl leading-snug">
                {q.text}
                {q.name && <span className="mt-1 block text-lg text-muted-foreground">– {q.name}</span>}
              </span>
            </li>
          ))}
        </ol>
        {data && !data.some((q) => !q.answered) && <p className="text-xl text-muted-foreground">No questions yet.</p>}
        <Link href={`/qa?s=${id}`} className="inline-block underline">
          Leave presenter view
        </Link>
      </div>
    );

  return (
    <div className="space-y-5">
      <Link href={`/qa?day=${p.dayOf(s.st)}`} className="inline-flex min-h-11 items-center gap-2 font-bold text-primary">
        <ArrowLeft aria-hidden className="size-5" /> All Q&amp;A on {fmtDay(p.dayOf(s.st), "long")}
      </Link>
      <div className="rounded-2xl border bg-card p-4">
        <h2 className="text-xl font-bold">{s.n}</h2>
        <p className="text-muted-foreground">{where}</p>
        <Link href={`/qa?s=${id}&present=1`} className="mt-2 inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline">
          <MonitorPlay aria-hidden className="size-5" /> Presenter view (to project)
        </Link>
        {chat && (
          <Link href={`/chat?t=s:${id}`} className="ml-4 inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline">
            <MessagesSquare aria-hidden className="size-5" /> Session chat
          </Link>
        )}
      </div>
      <form
        className="space-y-3 rounded-2xl border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run("POST", { s: id, text, name: showName && nameReady(card) ? card.name : "" }, "Your question was added.").then(() => setText(""));
        }}
      >
        <label htmlFor="qa-text" className={label}>
          Your question
        </label>
        <textarea id="qa-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={280} rows={3} className={cn(field, "py-2")} aria-describedby="qa-count" />
        <p id="qa-count" className="text-sm text-muted-foreground">
          {280 - text.length} characters left
        </p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} disabled={!nameReady(card)} className="size-5 accent-[var(--primary)]" />
          <span>{nameReady(card) ? `Show my name (${card.name})` : "Anonymous (add a name in your Profile to show it)"}</span>
        </label>
        <Btn type="submit" disabled={text.trim().length < 5}>
          Ask
        </Btn>
        <Status text={status} error={err || error} />
      </form>
      <section aria-labelledby="qs-h" className="space-y-2">
        <h2 id="qs-h" className="text-xl font-bold">
          Questions {data ? `(${data.length})` : ""}
        </h2>
        {data?.length === 0 && <p className="text-muted-foreground">No questions yet. Ask the first one.</p>}
        <ul className="space-y-2">
          {(data ?? []).map((q) => (
            <li key={q.id} className={cn("flex items-start gap-3 rounded-xl border bg-card p-3", q.answered && "opacity-80")}>
              <button
                type="button"
                aria-pressed={q.voted}
                disabled={q.mine}
                onClick={() => run("PATCH", { id: q.id, action: q.voted ? "unvote" : "vote" }, q.voted ? "Vote removed." : "Upvoted.")}
                aria-label={`${q.voted ? "Remove your upvote" : "Upvote"}: ${q.text}. ${q.votes} ${q.votes === 1 ? "vote" : "votes"}`}
                className={cn("flex min-h-11 min-w-14 flex-col items-center justify-center rounded-lg border-2 px-2", q.voted ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted", q.mine && "border-dashed")}
              >
                <ArrowBigUp aria-hidden className="size-5" />
                <span className="font-bold tabular-nums">{q.votes}</span>
              </button>
              <span className="flex-1">
                <span className="block">{q.text}</span>
                <span className="text-sm text-muted-foreground">
                  {q.name || "Anonymous"}
                  {q.mine ? " · your question" : ""}
                </span>
                {q.answered && (
                  <span className="mt-1 flex items-center gap-1 text-sm font-medium text-[var(--ok)]">
                    <CheckCircle2 aria-hidden className="size-4" /> Answered
                  </span>
                )}
              </span>
              {q.mine && (
                <button type="button" onClick={() => run("PATCH", { id: q.id, action: "delete" }, "Question removed.")} aria-label={`Remove your question: ${q.text}`} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted">
                  <Trash2 aria-hidden className="size-5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
