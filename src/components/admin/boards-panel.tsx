"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, FileUp, Coffee, EyeOff, Handshake, MessageSquareText, MessagesSquare, RefreshCw, Sparkles, Trash2, Trophy, Users, type LucideIcon } from "lucide-react";
import { Btn } from "@/components/ui-bits";
import { ClearAll } from "@/components/admin/clear-all";
import { fmtDay } from "@/lib/format";
import { ICEBREAKERS, MEET_KINDS, type ChatMediaInfo } from "@/lib/social";
import type { Features } from "@/lib/shared-settings";

type Boards = {
  prompt: string;
  questions: { id: string; session: string; day: string; sessionId: number; text: string; name: string; votes: number; answered: boolean; hidden: boolean; at: number }[];
  meetups: { id: string; title: string; day: string; time: string; place: string; note: string; people: string[] }[];
  icebreakers: { id: string; prompt: string; text: string; name: string; waves: number; at: number }[];
  profiles: { id: string; name: string; line: string; open: string[] }[];
  chats: { id: string; where: string; name: string; text: string; media?: ChatMediaInfo; hidden: boolean; at: number }[];
  names: { id: string; name: string; domain: string; how: string; at: number }[];
  listed: number;
  leaderboard: { id: string; name: string; points: number; sessions: number }[];
  stats: { players: number; requests: number; accepted: number };
};
type Guard = (what: string, run: () => void) => void;

/** One board in its own color: a colored edge, a tinted header with icon and count, and "Remove all". */
function Board({ id, title, icon: Icon, color, count, off, clear, children }: { id: string; title: string; icon: LucideIcon; color: string; count: number; off?: React.ReactNode; clear?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-2xl border-2 bg-card" style={{ borderColor: color }}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" style={{ background: `color-mix(in oklab, ${color} 14%, var(--card))` }}>
        <h3 id={id} className="flex items-center gap-3 text-xl font-bold">
          <span aria-hidden className="flex size-10 items-center justify-center rounded-xl text-white" style={{ background: color }}>
            <Icon className="size-5" />
          </span>
          {title} <span className="text-base font-normal text-muted-foreground">({count})</span>
        </h3>
        {clear}
      </div>
      <div className="space-y-3 p-4">
        {off}
        {count === 0 ? <p className="text-muted-foreground">Nothing here yet.</p> : children}
      </div>
    </section>
  );
}

const HOW: Record<string, string> = { orcid: "ORCID", list: "registration list", work: "work email with their name", organizer: "checked by an organizer", old: "from before these checks, must confirm again" };

/** Import of "name, email" lines: for those names, only that address is accepted. */
function RegistrationList({ listed, onAdd, onClear }: { listed: number; onAdd: (text: string) => void; onClear: () => void }) {
  const [text, setText] = useState("");
  const rows = text.split(/\r?\n/).filter((l) => l.includes("@")).length;
  return (
    <details className="rounded-xl border-2 border-dashed p-4">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
        <FileUp aria-hidden className="size-5 text-primary" /> Registration list: {listed ? `${listed} addresses` : "none imported"}
      </summary>
      <div className="space-y-3 pt-2">
        <p className="text-sm text-muted-foreground">Optional: authors can already confirm with ORCID or a work email. Paste or choose a file with one “Full name, email” per line, for example from the registration system. For these names only that address is accepted, and anyone using one with another address loses it. Only scrambled fingerprints are stored, never the addresses.</p>
        <label htmlFor="reg-list" className="block font-bold">
          Names and emails
        </label>
        <textarea id="reg-list" value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Jane Smith, jane.smith@university.edu" className="w-full rounded-lg border-2 bg-background p-3" />
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-primary px-4 font-bold text-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]">
            Choose a CSV file
            <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={async (e) => setText((await e.target.files?.[0]?.text()) ?? "")} />
          </label>
          <Btn disabled={!rows} onClick={() => (onAdd(text), setText(""))}>
            Import {rows || ""} {rows === 1 ? "line" : "lines"}
          </Btn>
          {listed > 0 && (
            <Btn variant="ghost" onClick={onClear}>
              <Trash2 aria-hidden className="size-5" /> Remove the list
            </Btn>
          )}
        </div>
      </div>
    </details>
  );
}

/** The icebreaker question attendees see: an organizer picks a suggestion or writes one. */
function PromptChooser({ current, onSet }: { current: string; onSet: (text: string) => void }) {
  const known = ICEBREAKERS.some((x) => x.text === current);
  const [pick, setPick] = useState(current && !known ? "own" : current);
  const [own, setOwn] = useState(known ? "" : current);
  const text = (pick === "own" ? own : pick).trim();
  return (
    <div className="space-y-3 rounded-xl border-2 border-dashed p-4">
      <p>
        <span className="block text-sm font-bold text-muted-foreground uppercase">Attendees see now</span>
        <span className="text-lg font-bold">{current || "No question. Choose one below."}</span>
      </p>
      <div>
        <label htmlFor="ib-pick" className="mb-1 block font-bold">
          Choose the question
        </label>
        <select id="ib-pick" value={pick} onChange={(e) => setPick(e.target.value)} className="min-h-11 w-full rounded-lg border-2 bg-background px-3">
          <option value="">Choose…</option>
          {ICEBREAKERS.map((x) => (
            <option key={x.id} value={x.text}>
              {x.text}
            </option>
          ))}
          <option value="own">Write my own…</option>
        </select>
      </div>
      {pick === "own" && (
        <div>
          <label htmlFor="ib-own" className="mb-1 block font-bold">
            Your question
          </label>
          <input id="ib-own" value={own} onChange={(e) => setOwn(e.target.value)} maxLength={160} className="min-h-11 w-full rounded-lg border-2 bg-background px-3" />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn disabled={text.length < 8 || text === current} onClick={() => onSet(text)}>
          <Sparkles aria-hidden className="size-5" /> Show this question
        </Btn>
        {current && (
          <Btn variant="outline" onClick={() => onSet("")}>
            <EyeOff aria-hidden className="size-5" /> Take it down
          </Btn>
        )}
      </div>
    </div>
  );
}

/**
 * Organisers: the Connect boards in one place, each in its own color. Mark Q&A questions answered or hide them, and
 * remove one item or everything on a board. Changes need the emailed code.
 */
export function BoardsPanel({ features, guard, reset }: { features: Features | undefined; guard: Guard; reset: () => void }) {
  const [data, setData] = useState<Boards | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/boards", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status === 401 ? "Sign in again." : `Could not load (${r.status}).`);
      setData(await r.json());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 20000);
    return () => (clearTimeout(first), clearInterval(t));
  }, [load]);

  const act = (what: string, body: object, done: string) =>
    guard(what, async () => {
      setStatus("Saving…");
      const r = await fetch("/api/admin/boards", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setStatus(done);
        load();
      } else {
        if (j.stepUp) reset();
        setStatus(j.error ?? "Could not change it.");
      }
    });
  const clear = (kind: string, count: number, what: string, note?: string) => (
    <ClearAll count={count} what={what} note={note} onConfirm={() => act(`remove all ${what}`, { kind, action: "clear" }, `All ${what} removed.`)} />
  );

  const on = (f: keyof Features) => !!features?.[f];
  const off = (f: keyof Features, name: string) => (on(f) ? null : <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">{name} is turned off for attendees (App controls → Optional features).</p>);
  const item = "rounded-xl border bg-background p-3";
  const kindLabel = (k: string) => MEET_KINDS.find((x) => x.id === k)?.label ?? k;

  return (
    <section aria-labelledby="boards-h" className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="boards-h" className="flex items-center gap-2 text-2xl font-bold">
          <Users aria-hidden className="size-6 text-primary" /> Connect boards
        </h2>
        <Btn variant="outline" onClick={load}>
          <RefreshCw aria-hidden className="size-5" /> Refresh
        </Btn>
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status" className="font-medium empty:hidden">
        {status}
      </p>
      {data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ["On the leaderboard", data.stats.players],
              ["Meeting requests", data.stats.requests],
              ["Accepted", data.stats.accepted],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border bg-card p-3">
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd className="text-2xl font-bold tabular-nums">{Number(v).toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>

          <Board id="bn-h" title="Confirmed names" icon={BadgeCheck} color="#0f6f78" count={data.names.length} off={<RegistrationList listed={data.listed} onAdd={(text) => act("import the registration list", { kind: "list", text }, "The registration list was imported.")} onClear={() => act("remove the registration list", { kind: "emails", action: "clear" }, "The registration list was removed.")} />} clear={clear("identity", data.names.length, "confirmed names", "Everyone has to confirm their name again before using Connect.")}>
            <p className="text-sm text-muted-foreground">Authors and keynote speakers, and how each one proved it, without anyone having to approve it. Remove one to release the name. Full addresses are not kept.</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.names.map((x) => (
                <li key={x.id} className={item}>
                  <p className="font-bold">{x.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {x.how === "orcid" ? "" : `@${x.domain} · `}{HOW[x.how] ?? ""} · {new Date(x.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  <Btn variant="ghost" onClick={() => act(`release the name ${x.name}`, { kind: "identity", id: x.id }, `${x.name} was released.`)}>
                    <Trash2 aria-hidden className="size-5" /> Remove<span className="sr-only"> {x.name}</span>
                  </Btn>
                </li>
              ))}
            </ul>
          </Board>

          <Board id="blb-h" title="Energy leaderboard" icon={Trophy} color="#1f7a4d" count={data.leaderboard.length} off={off("leaderboard", "The energy leaderboard")} clear={clear("leaderboard", data.leaderboard.length, "leaderboard players", "Everyone starts again from 0. A copy is kept on the server (players_backup).")}>
            <ol className="divide-y rounded-xl border bg-background">
              {data.leaderboard.slice(0, 100).map((x, i) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
                  <span className="w-8 text-right font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{x.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {x.sessions} {x.sessions === 1 ? "session" : "sessions"}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">{x.points} pts</span>
                  <Btn variant="ghost" aria-label={`Remove ${x.name} from the leaderboard`} onClick={() => act(`remove ${x.name} from the leaderboard`, { kind: "player", id: x.id }, `${x.name} was removed from the leaderboard.`)}>
                    <Trash2 aria-hidden className="size-5" /> Remove
                  </Btn>
                </li>
              ))}
            </ol>
          </Board>

          <Board id="bq-h" title="Live Q&A" icon={MessageSquareText} color="#2e4ea2" count={data.questions.length} off={off("qa", "Live Q&A")} clear={clear("question", data.questions.length, "questions")}>
            {[...new Set(data.questions.map((q) => q.day))].sort().map((day) => (
              <section key={day} aria-label={day ? fmtDay(day, "long") : "Other"} className="space-y-2">
                <h4 className="pt-1 text-lg font-bold">
                  {day ? fmtDay(day, "long") : "Other"} <span className="text-sm font-normal text-muted-foreground">({data.questions.filter((q) => q.day === day).length})</span>
                </h4>
            <ul className="space-y-2">
              {data.questions.filter((q) => q.day === day).map((q) => (
                <li key={q.id} className={item}>
                  <p className="text-sm text-muted-foreground">
                    <Link href={`/qa?s=${q.sessionId}&present=1`} className="underline">
                      {q.session}
                    </Link>{" "}
                    · {q.votes} votes · {q.name || "Anonymous"}
                    {q.answered ? " · answered" : ""}
                    {q.hidden ? " · hidden" : ""}
                  </p>
                  <p className="my-1">{q.text}</p>
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="outline" onClick={() => act("change a Q&A question", { kind: "question", id: q.id, action: "answered" }, q.answered ? "Marked as not answered." : "Marked as answered.")}>
                      <CheckCircle2 aria-hidden className="size-5" /> {q.answered ? "Not answered" : "Answered"}
                    </Btn>
                    <Btn variant="outline" onClick={() => act("hide a Q&A question", { kind: "question", id: q.id, action: "hide" }, q.hidden ? "Question shown again." : "Question hidden.")}>
                      <EyeOff aria-hidden className="size-5" /> {q.hidden ? "Show" : "Hide"}
                    </Btn>
                    <Btn variant="ghost" onClick={() => act("remove a Q&A question", { kind: "question", id: q.id, action: "remove" }, "Question removed.")}>
                      <Trash2 aria-hidden className="size-5" /> Remove
                    </Btn>
                  </div>
                </li>
              ))}
            </ul>
              </section>
            ))}
          </Board>

          <Board id="bm-h" title="Meetups" icon={Coffee} color="#b5521a" count={data.meetups.length} off={off("meetups", "Meetups & icebreakers")} clear={clear("meetup", data.meetups.length, "meetups")}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.meetups.map((m) => (
                <li key={m.id} className={item}>
                  <p className="font-bold">{m.title}</p>
                  <p className="text-sm">
                    {fmtDay(m.day, "long")}, {m.time} · {m.place} · {m.people.length} going
                  </p>
                  {m.note && <p className="text-sm text-muted-foreground">“{m.note}”</p>}
                  <Btn variant="ghost" onClick={() => act(`remove the meetup “${m.title}”`, { kind: "meetup", id: m.id }, "Meetup removed.")}>
                    <Trash2 aria-hidden className="size-5" /> Remove<span className="sr-only"> {m.title}</span>
                  </Btn>
                </li>
              ))}
            </ul>
          </Board>

          <Board id="bi-h" title="Icebreakers" icon={Sparkles} color="#a63a6c" count={data.icebreakers.length} off={<>{off("meetups", "Meetups & icebreakers")}<PromptChooser key={data.prompt} current={data.prompt} onSet={(text) => act(text ? "change the icebreaker question" : "take down the icebreaker question", { kind: "prompt", text }, text ? "Attendees now see this question." : "The question was taken down.")} /></>} clear={clear("icebreaker", data.icebreakers.length, "icebreaker answers")}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.icebreakers.map((x) => (
                <li key={x.id} className={item}>
                  <p className="text-sm text-muted-foreground">{x.prompt}</p>
                  <p>
                    “{x.text}” – {x.name} · {x.waves} waves
                  </p>
                  <Btn variant="ghost" onClick={() => act("remove an icebreaker answer", { kind: "icebreaker", id: x.id }, "Answer removed.")}>
                    <Trash2 aria-hidden className="size-5" /> Remove<span className="sr-only"> the answer by {x.name}</span>
                  </Btn>
                </li>
              ))}
            </ul>
          </Board>

          <Board id="bp-h" title="Meeting profiles" icon={Handshake} color="#2a71ac" count={data.profiles.length} off={off("meetings", "Meeting requests")} clear={clear("profile", data.profiles.length, "meeting profiles", "Requests people already sent each other are kept.")}>
            <p className="text-sm text-muted-foreground">Messages and contact details are private between attendees and not shown here.</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.profiles.map((x) => (
                <li key={x.id} className={item}>
                  <p className="font-bold">{x.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {x.line} · open to {x.open.map(kindLabel).join(", ")}
                  </p>
                  <Btn variant="ghost" onClick={() => act(`remove ${x.name}’s meeting profile`, { kind: "profile", id: x.id }, "Profile removed.")}>
                    <Trash2 aria-hidden className="size-5" /> Remove<span className="sr-only"> {x.name}</span>
                  </Btn>
                </li>
              ))}
            </ul>
          </Board>

          <Board id="bc-h" title="Group chats" icon={MessagesSquare} color="#6a4fa3" count={data.chats.length} off={off("chat", "Chats")} clear={clear("chat", data.chats.length, "group chat messages", "Session, meetup and outing chats. Private chats are not touched.")}>
            <p className="text-sm text-muted-foreground">Session, meetup and outing chats. Private chats between two people are never shown here. Messages are deleted 7 days after the conference.</p>
            <ul className="space-y-2">
              {data.chats.map((m) => (
                <li key={m.id} className={item}>
                  <p className="text-sm text-muted-foreground">
                    {m.where} · {m.name}
                    {m.hidden ? " · hidden" : ""}
                  </p>
                  {m.media?.kind === "image" && (
                    // eslint-disable-next-line @next/next/no-img-element -- a private file, never cached or resized
                    <img src={`/api/chat/media?id=${m.media.id}`} alt={m.text || `Photo from ${m.name}`} className="my-2 max-h-64 rounded-xl border" />
                  )}
                  {m.media?.kind === "audio" && <audio controls preload="none" src={`/api/chat/media?id=${m.media.id}`} aria-label={`Voice message from ${m.name}`} className="my-2 w-full max-w-sm" />}
                  <p className="my-1">{m.text}</p>
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="outline" onClick={() => act("hide a chat message", { kind: "chat", id: m.id, action: "hide" }, m.hidden ? "Message shown again." : "Message hidden.")}>
                      <EyeOff aria-hidden className="size-5" /> {m.hidden ? "Show" : "Hide"}
                    </Btn>
                    <Btn variant="ghost" onClick={() => act("remove a chat message", { kind: "chat", id: m.id, action: "remove" }, "Message removed.")}>
                      <Trash2 aria-hidden className="size-5" /> Remove
                    </Btn>
                  </div>
                </li>
              ))}
            </ul>
          </Board>
        </>
      )}
    </section>
  );
}
