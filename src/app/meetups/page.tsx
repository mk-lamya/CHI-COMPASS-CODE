"use client";
import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock, Hand, MapPin, MessagesSquare, Plus, Trash2, Users, X } from "lucide-react";
import { useAdmin } from "@/lib/store";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { fmtDay } from "@/lib/format";
import type { IcebreakerPost, MeetupPublic } from "@/lib/social";
import { Btn, Loading } from "@/components/ui-bits";
import { FeaturePage, Status, api, field, label, useLive } from "@/components/connect/common";
import { LetterAvatar } from "@/components/avatar";
import { cn } from "@/lib/utils";

type State = { meetups: MeetupPublic[]; prompt: { id: string; text: string } | null; posts: IcebreakerPost[] };

/** Meetups at the venue (small, informal, anyone can start one) and the icebreaker board (a question the organizers choose). */
export default function MeetupsPage() {
  return (
    <FeaturePage feature="meetups" banner={["tab-meetups", "Conference attendees chatting around standing tables during a break"]} title="Meetups & icebreakers" intro="Start or join a small meetup at the venue, and break the ice with the organizers’ question." icon={Users}>
      <Boards />
    </FeaturePage>
  );
}

function Boards() {
  const { data: p, error: pErr } = useProgramme();
  const { card } = useApp();
  const { data, setData, error } = useLive<State>("/api/meetups", 15000);
  const [tab, setTab] = useState<"meetups" | "ice">("meetups");
  const name = card.name;
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const run = async (method: "POST" | "PATCH", body: object, done: string) => {
    setErr("");
    try {
      setData(await api<State>("/api/meetups", method, body));
      setStatus(done);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      // The organizers changed the question meanwhile: show the new one
      const now = (e as { data?: State }).data;
      if (now?.meetups) setData(now);
      return false;
    }
  };
  if (!p || !data) return <Loading error={pErr || error} />;
  return (
    <div className="space-y-5">
      <div className="max-w-sm">
        <p className={label}>Your name on the boards</p>
        <p className="flex min-h-11 flex-wrap items-center gap-3">
          <LetterAvatar name={name} className="size-9" /> <span className="font-medium">{name}</span>
          <Link href="/card" className="inline-flex min-h-11 items-center text-sm text-primary underline">
            Change in Profile
          </Link>
        </p>
      </div>
      <div role="tablist" aria-label="Boards" className="flex gap-2">
        {(
          [
            ["meetups", "Meetups", Users],
            ["ice", "Icebreakers", Hand],
          ] as const
        ).map(([id, text, Icon]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 font-medium", tab === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
            <Icon aria-hidden className="size-5" /> {text}
          </button>
        ))}
      </div>
      <Status text={status} error={err} />
      {tab === "meetups" ? <Meetups days={p.days} list={data.meetups} name={name} run={run} /> : <Icebreakers data={data} name={name} run={run} />}
    </div>
  );
}

type Run = (method: "POST" | "PATCH", body: object, done: string) => Promise<boolean>;

function Meetups({ days, list, name, run }: { days: string[]; list: MeetupPublic[]; name: string; run: Run }) {
  const chat = useAdmin((s) => s.features?.chat);
  const [form, setForm] = useState<null | { title: string; topic: string; day: string; time: string; place: string; max: number; note: string }>(null);
  return (
    <section aria-label="Meetups" className="space-y-4">
      {!form ? (
        <Btn onClick={() => setForm({ title: "", topic: "", day: days[0] ?? "", time: "12:30", place: "", max: 8, note: "" })}>
          <Plus aria-hidden className="size-5" /> Start a meetup
        </Btn>
      ) : (
        <form
          className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("POST", { type: "meetup", name, ...form }, "Your meetup is on the board.")) setForm(null);
          }}
        >
          <div className="sm:col-span-2">
            <label htmlFor="mu-title" className={label}>
              What’s it about?
            </label>
            <input id="mu-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={80} placeholder="e.g. First-timers lunch, Accessibility researchers coffee" className={field} required />
          </div>
          <div>
            <label htmlFor="mu-day" className={label}>
              Day
            </label>
            <select id="mu-day" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} className={field}>
              {days.map((d) => (
                <option key={d} value={d}>
                  {fmtDay(d, "long")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="mu-time" className={label}>
              Time
            </label>
            <input id="mu-time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className={field} required />
          </div>
          <div>
            <label htmlFor="mu-place" className={label}>
              Where to meet
            </label>
            <input id="mu-place" value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} maxLength={100} placeholder="e.g. By the registration desk" className={field} required />
          </div>
          <div>
            <label htmlFor="mu-max" className={label}>
              Up to how many people
            </label>
            <input id="mu-max" type="number" min={2} max={30} value={form.max} onChange={(e) => setForm({ ...form, max: Number(e.target.value) })} className={field} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="mu-note" className={label}>
              Note (optional)
            </label>
            <input id="mu-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={240} placeholder="e.g. Quiet corner, step-free" className={field} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit" disabled={!name.trim() || !form.title.trim() || !form.place.trim()}>
              Post the meetup
            </Btn>
            <Btn type="button" variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Btn>
          </div>
          {!name.trim() && <p className="text-sm text-muted-foreground sm:col-span-2">Add your name above first.</p>}
        </form>
      )}
      {list.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-4 text-muted-foreground">No meetups yet. Start one: a coffee, a lunch table, a topic chat.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((m) => {
            const full = m.people.length >= m.max;
            return (
              <li key={m.id} className="space-y-2 rounded-2xl border bg-card p-4">
                <h3 className="text-lg font-bold">{m.title}</h3>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays aria-hidden className="size-4" /> {fmtDay(m.day, "long")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock aria-hidden className="size-4" /> {m.time}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin aria-hidden className="size-4" /> {m.place}
                  </span>
                </p>
                {m.note && <p className="text-sm text-muted-foreground">{m.note}</p>}
                <p className="text-sm">
                  <strong>
                    {m.people.length} of {m.max}
                  </strong>{" "}
                  going: {m.people.join(", ")}
                </p>
                {m.mine && chat && (
                  <Link href={`/chat?t=mu:${m.id}`} className="mr-2 inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-primary px-4 font-bold text-primary hover:bg-primary/10">
                    <MessagesSquare aria-hidden className="size-5" /> Group chat<span className="sr-only"> for {m.title}</span>
                  </Link>
                )}
                {m.mine ? (
                  <Btn variant="outline" onClick={() => run("PATCH", { id: m.id, action: "leave" }, m.mine === "host" ? "Meetup canceled." : "You left the meetup.")}>
                    <X aria-hidden className="size-5" /> {m.mine === "host" ? "Cancel meetup" : "Leave"}
                  </Btn>
                ) : (
                  <Btn disabled={full || !name.trim()} onClick={() => run("PATCH", { id: m.id, action: "join", name }, `You joined “${m.title}”.`)}>
                    {full ? "Full" : "Join"}
                  </Btn>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Icebreakers({ data, name, run }: { data: State; name: string; run: Run }) {
  const [text, setText] = useState("");
  const { prompt, posts } = data;
  if (!prompt)
    return (
      <section aria-label="Icebreakers" className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center">
        <Hand aria-hidden className="size-10 text-primary" />
        <p className="text-lg font-bold">No question right now</p>
        <p className="text-muted-foreground">The organizers choose the icebreaker question. It appears here as soon as they post one.</p>
      </section>
    );
  return (
    <section aria-label="Icebreakers" className="space-y-4">
      <div className="rounded-2xl border-l-4 border-[#f4b32b] bg-card p-5">
        <p className="text-sm font-bold text-muted-foreground uppercase">Question from the organizers</p>
        <p className="text-2xl font-bold">{prompt.text}</p>
        <form
          className="mt-3 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("POST", { type: "icebreaker", promptId: prompt.id, text, name }, "Your answer is on the board.")) setText("");
          }}
        >
          <label htmlFor="ib-text" className="mb-1 block font-bold">
            Your answer <span className="font-normal text-muted-foreground">(only if you feel like it)</span>
          </label>
          <textarea id="ib-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={280} rows={2} className={cn(field, "py-2")} />
          <Btn type="submit" disabled={!name.trim() || text.trim().length < 3}>
            Share my answer
          </Btn>
        </form>
      </div>
      {posts.length === 0 ? (
        <p className="text-muted-foreground">No answers yet. Share yours, then say hi to people whose answers you like.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {posts.map((x) => (
            <li key={x.id} className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
              <p className="flex-1">“{x.text}”</p>
              <p className="text-sm text-muted-foreground">– {x.name}</p>
              <div className="flex items-center gap-2">
                {x.mine ? (
                  <>
                    <span className="text-sm">
                      {x.waves} {x.waves === 1 ? "wave" : "waves"}
                    </span>
                    <button type="button" onClick={() => run("PATCH", { id: x.id, action: "delete" }, "Answer removed.")} aria-label="Remove your answer" className="ml-auto inline-flex size-11 items-center justify-center rounded-full hover:bg-muted">
                      <Trash2 aria-hidden className="size-5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    aria-pressed={x.waved}
                    onClick={() => run("PATCH", { id: x.id, action: x.waved ? "unwave" : "wave" }, x.waved ? "Wave taken back." : `You waved at ${x.name}.`)}
                    className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 font-medium", x.waved ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
                  >
                    <Hand aria-hidden className="size-5" /> {x.waved ? "Waved" : "Wave hi"} <span className="tabular-nums">· {x.waves}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
