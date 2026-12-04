"use client";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Handshake, Inbox, Info, Loader2, MessagesSquare, Send, Sparkles, X } from "lucide-react";
import { KindBadge, MEET_UI } from "@/components/connect/meet-kinds";
import { NotifyCard, useNotifications } from "@/components/notifications";
import { useAdmin } from "@/lib/store";
import { useProgramme, type Indexed } from "@/lib/programme";
import { usePeople } from "@/lib/people";
import { rankRequests, type Pick } from "@/lib/meet-pick";
import { useApp } from "@/lib/store";
import { MEET_KINDS, type MeetKind, type MeetProfilePublic, type MeetRequestPublic, type MeetState } from "@/lib/social";
import { Btn, Loading } from "@/components/ui-bits";
import { FeaturePage, Status, api, field, label, useLive } from "@/components/connect/common";
import { LetterAvatar } from "@/components/avatar";
import { cn } from "@/lib/utils";

const KIND = Object.fromEntries(MEET_KINDS.map((k) => [k.id, k.label])) as Record<MeetKind, string>;
const STATUS = { pending: "Waiting for an answer", accepted: "Accepted", declined: "Declined" } as const;

/**
 * Meeting requests: people who are open to meetings (collaboration, internships, mentoring…) list themselves;
 * others send a request. How to reach each other is shared only when a request is accepted.
 */
export default function MeetPage() {
  return (
    <Suspense fallback={<Loading />}>
    <FeaturePage feature="meetings" banner={["tab-card", "Conference attendees talking during a coffee break"]} title="Meeting requests" intro="Ask for a meeting about a collaboration, an internship or advice. Contact details are shared only when a request is accepted." icon={Handshake}>
      <Meet />
    </FeaturePage>
    </Suspense>
  );
}

function Meet() {
  const { data: p, error: pErr } = useProgramme();
  const { data, setData, error } = useLive<MeetState>("/api/meet", 20000);
  // The tab is in the address, so links such as "Edit my offers" always open the right one
  const sp = useSearchParams();
  const router = useRouter();
  const t = sp.get("tab");
  const tab = t === "inbox" || t === "sent" || t === "me" ? t : "people";
  const setTab = (x: string) => {
    setStatus("");
    setErr("");
    router.replace(x === "people" ? "/meet" : `/meet?tab=${x}`, { scroll: false });
  };
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const run = async (method: "POST" | "PATCH", body: object, done: string) => {
    setErr("");
    try {
      setData(await api<MeetState>("/api/meet", method, body));
      setStatus(done);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };
  const interests = useApp((s) => s.interests);
  if (!p || !data) return <Loading error={pErr || error} />;
  const myTopics = interests.map((id) => p.topicById.get(id)?.label).filter((x): x is string => !!x).slice(0, 8);
  const waiting = data.inbox.filter((r) => r.status === "pending").length;
  const tabs = [
    ["people", "People open to meet", Handshake],
    ["inbox", `Requests for you${waiting ? ` (${waiting} new)` : ""}`, Inbox],
    ["sent", "Sent", Send],
    ["me", data.profile ? "Edit my meeting profile" : "Be open to meetings", Check],
  ] as const;
  return (
    <div className="space-y-5">
      <NotifyHint />
      <div role="tablist" aria-label="Meeting requests" className="flex flex-wrap gap-2">
        {tabs.map(([id, text, Icon]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 font-medium", tab === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
            <Icon aria-hidden className="size-5" /> {text}
          </button>
        ))}
      </div>
      <Status text={status} error={err} />
      {tab === "people" && <People key={sp.get("to") ?? ""} asked={sp.get("to")} topics={myTopics} people={data.people} myContact={data.profile?.contact ?? ""} run={run} />}
      {tab === "inbox" && <BestRequests p={p} data={data} run={run} />}
      {tab === "sent" && <Requests list={data.sent} run={run} />}
      {tab === "me" && <Profile data={data} topicsOf={p.topics} run={run} />}
      {tab !== "me" && data.profile && (
        <Link href="/meet/offers" className="lift inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-4 font-bold text-primary">
          <Check aria-hidden className="size-5" /> My offers ({data.profile.open.length})
        </Link>
      )}
    </div>
  );
}

/** The name is always the profile's full name. */
function AsMe() {
  const name = useApp((s) => s.card.name);
  return (
    <p className="flex min-h-11 flex-wrap items-center gap-3">
      <LetterAvatar name={name} className="size-9" /> <span className="font-medium">{name}</span>
      <Link href="/card" className="inline-flex min-h-11 items-center text-sm text-primary underline">
        Change in Profile
      </Link>
    </p>
  );
}

type Run = (method: "POST" | "PATCH", body: object, done: string) => Promise<boolean>;

function People({ people, myContact, asked, topics, run }: { people: MeetProfilePublic[]; myContact: string; /** ?to=<profile id> (from a chat profile) opens the form for that person */ asked: string | null; topics: string[]; run: Run }) {
  const { card } = useApp();
  const [kind, setKind] = useState<MeetKind | "all">("all");
  const [open, setOpen] = useState<string | null>(asked);
  const [form, setForm] = useState({ kind: people.find((x) => x.id === asked)?.open[0] ?? ("collaboration" as MeetKind), message: "", when: "", contact: myContact, name: card.name, line: card.line });
  const list = people.filter((x) => !x.mine && (kind === "all" || x.open.includes(kind))).sort((x, y) => Number(y.id === asked) - Number(x.id === asked));
  return (
    <section aria-label="People open to meet" className="space-y-4">
      <div className="max-w-sm">
        <label htmlFor="mt-kind" className={label}>
          Show people open to
        </label>
        <select id="mt-kind" value={kind} onChange={(e) => setKind(e.target.value as MeetKind | "all")} className={field}>
          <option value="all">Any kind of meeting</option>
          {MEET_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </div>
      {list.length === 0 && <p className="rounded-2xl border border-dashed p-4 text-muted-foreground">Nobody here yet. Be the first: open your own meeting profile.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((x) => (
          <li key={x.id} className="space-y-2 rounded-2xl border bg-card p-4">
            <div className="flex items-center gap-3">
              <LetterAvatar name={x.name} className="size-11 text-lg" />
              <h3 className="text-lg font-bold">{x.name}</h3>
            </div>
            {x.line && <p className="text-muted-foreground">{x.line}</p>}
            <p className="text-sm">
              <span className="font-medium">Open to:</span> {x.open.map((k) => KIND[k]).join(", ")}
            </p>
            {x.topics.length > 0 && <p className="text-sm text-muted-foreground">Topics: {x.topics.join(", ")}</p>}
            {open === x.id ? (
              <form
                className="space-y-2 border-t pt-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run("POST", { action: "request", to: x.id, ...form, name: card.name, topics }, `Request sent to ${x.name}.`)) setOpen(null);
                }}
              >
                <div>
                  <label htmlFor={`k-${x.id}`} className={label}>
                    Kind of meeting
                  </label>
                  <select id={`k-${x.id}`} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as MeetKind })} className={field}>
                    {x.open.map((k) => (
                      <option key={k} value={k}>
                        {KIND[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`m-${x.id}`} className={label}>
                    Message
                  </label>
                  <textarea id={`m-${x.id}`} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={3} maxLength={500} placeholder="Who you are and why you’d like to meet" className={cn(field, "py-2")} />
                </div>
                <div>
                  <label htmlFor={`w-${x.id}`} className={label}>
                    What time works for you (optional)
                  </label>
                  <input id={`w-${x.id}`} value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} maxLength={80} placeholder="e.g. Tuesday coffee break" className={field} />
                </div>
                <div>
                  <p className={label}>Your name</p>
                  <AsMe />
                  {topics.length > 0 && <p className="text-sm text-muted-foreground">Your interests are sent with it: {topics.join(", ")}.</p>}
                </div>
                <div>
                  <label htmlFor={`c-${x.id}`} className={label}>
                    How they can reach you if they accept
                  </label>
                  <input id={`c-${x.id}`} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} maxLength={160} placeholder="Email, phone, or where to find you" className={field} />
                </div>
                <div className="flex gap-2">
                  <Btn type="submit" disabled={!card.name || form.message.trim().length < 10 || !form.contact.trim()}>
                    Send request
                  </Btn>
                  <Btn type="button" variant="ghost" onClick={() => setOpen(null)}>
                    Cancel
                  </Btn>
                </div>
              </form>
            ) : (
              <Btn
                variant="outline"
                onClick={() => {
                  setForm((f) => ({ ...f, kind: x.open[0] }));
                  setOpen(x.id);
                }}
              >
                Ask for a meeting
              </Btn>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Requests for you, with "Choose the best for me" for people who receive a lot of them: a shortlist of the waiting
 * requests that fit their work best, each with the reasons. The rest stay one tap away.
 */
function BestRequests({ p, data, run }: { p: Indexed; data: MeetState; run: Run }) {
  const card = useApp((s) => s.card);
  const interests = useApp((s) => s.interests);
  const waiting = data.inbox.filter((r) => r.status === "pending");
  const kindsIn = MEET_KINDS.filter((k) => waiting.some((r) => r.kind === k.id));
  const [n, setN] = useState(3);
  const [skip, setSkip] = useState<MeetKind[]>([]);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [asked, setAsked] = useState(0);
  const { data: people } = usePeople(!!card.person);
  const loading = !!card.person && !people;
  const choose = () => {
    const person = card.person ? people?.find((x) => x.id === card.person) : undefined;
    const label = (id: string) => p.topicById.get(id)?.label ?? "";
    const me = {
      topics: [...new Set([...interests, ...(person?.tp ?? [])].map(label).concat(data.profile?.topics ?? []))].filter(Boolean),
      line: `${card.line} ${data.profile?.line ?? ""}`,
      papers: (person?.c ?? []).map((id) => p.contentById.get(id)).filter((c) => !!c).map((c) => ({ t: c.t, ab: c.ab })),
    };
    setPicks(rankRequests(p, me, waiting.filter((r) => !skip.includes(r.kind))).filter((x) => x.fits).slice(0, n));
    setAsked(n);
  };
  if (!waiting.length && !picks) return <Requests list={data.inbox} incoming run={run} />;
  const ids = new Set(picks?.map((x) => x.id));
  const best = (picks ?? []).map((x) => data.inbox.find((r) => r.id === x.id)).filter((r): r is MeetRequestPublic => !!r);
  const others = data.inbox.filter((r) => !ids.has(r.id));
  return (
    <div className="space-y-6">
      {waiting.length > 1 && (
        <section aria-labelledby="best-h" className="space-y-4 rounded-2xl border-2 border-primary bg-card p-5">
          <div>
            <h2 id="best-h" className="flex items-center gap-2 text-xl font-bold">
              <Sparkles aria-hidden className="size-6 text-primary" /> {waiting.length} requests waiting. Short on time?
            </h2>
            <p className="text-muted-foreground">We can pick the ones that fit your work best and tell you why. You decide; nobody is accepted or declined for you.</p>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="best-n" className={label}>
                How many
              </label>
              <select id="best-n" value={n} onChange={(e) => setN(Number(e.target.value))} className={cn(field, "w-auto pr-8")}>
                {[3, 5, 10].map((x) => (
                  <option key={x} value={x}>
                    The best {x}
                  </option>
                ))}
              </select>
            </div>
            {kindsIn.length > 1 && (
              <fieldset>
                <legend className={label}>Include</legend>
                <div className="flex flex-wrap gap-2">
                  {kindsIn.map((k) => (
                    <label key={k.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                      <input type="checkbox" checked={!skip.includes(k.id)} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== k.id) : [...skip, k.id])} className="size-5 accent-[var(--primary)]" />
                      {k.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <Btn onClick={choose} disabled={loading || kindsIn.every((k) => skip.includes(k.id))}>
              <Sparkles aria-hidden className="size-5" /> {picks ? "Choose again" : "Choose the best for me"}
            </Btn>
          </div>
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary underline">How are they chosen?</summary>
            <p className="pb-1 text-muted-foreground">
              Each request is compared with your interests, your “Ask me about” line and your CHI papers: shared topics, words close to your work, a mention of one of your papers, how clearly it says what they want, and a suggested time. The same message sent to several people counts less. Names, gender, country and fame are never used. It all happens on your device.
            </p>
          </details>
        </section>
      )}
      {picks && (
        <section aria-labelledby="picks-h" className="space-y-3" role="status">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="picks-h" className="text-xl font-bold">
              {!best.length ? "No clear match" : best.length === 1 ? "The best one for you" : `The best ${best.length} for you`}
            </h2>
            <Btn variant="ghost" onClick={() => setPicks(null)}>
              Show all requests
            </Btn>
          </div>
          {best.length > 0 && best.length < asked && <p className="text-muted-foreground">Only {best.length} of the waiting requests {best.length === 1 ? "relates" : "relate"} to your work, so we didn’t add others to reach {asked}.</p>}
          {best.length ? <RequestList list={best} incoming why={new Map(picks.map((x) => [x.id, x]))} run={run} /> : <p className="text-muted-foreground">None of the waiting requests clearly relates to your work. Adding interests or an “Ask me about” line to your profile helps us choose.</p>}
        </section>
      )}
      {!picks ? (
        <Requests list={data.inbox} incoming run={run} />
      ) : (
        others.length > 0 && (
          <details className="group rounded-2xl border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-bold [&::-webkit-details-marker]:hidden">
              <span className="flex-1">All other requests ({others.length})</span>
              <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t p-4">
              <Requests list={others} incoming run={run} />
            </div>
          </details>
        )
      )}
    </div>
  );
}

function Requests({ list, incoming, run }: { list: MeetRequestPublic[]; incoming?: boolean; run: Run }) {
  if (!list.length) return <p className="rounded-2xl border border-dashed p-4 text-muted-foreground">{incoming ? "No requests yet." : "You haven’t sent any requests."}</p>;
  // Requests for you are sorted into sections by what people want (internship, collaboration…)
  const groups = MEET_KINDS.map((k) => ({ k, rows: list.filter((r) => r.kind === k.id) })).filter((g) => g.rows.length);
  if (!incoming) return <RequestList list={list} run={run} />;
  return (
    <div className="stagger space-y-6">
      {groups.map(({ k, rows }) => {
        const ui = MEET_UI[k.id];
        const waiting = rows.filter((r) => r.status === "pending").length;
        return (
          <section key={k.id} aria-label={`${k.label}: ${rows.length}`} className="space-y-3">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <span aria-hidden className={cn("flex size-8 items-center justify-center rounded-lg text-white", ui.bar)}>
                <ui.icon className="size-4" />
              </span>
              {k.label}
              <span className="text-sm font-medium text-muted-foreground">
                {rows.length} {rows.length === 1 ? "request" : "requests"}
                {waiting ? ` · ${waiting} waiting` : ""}
              </span>
            </h3>
            <RequestList list={rows} incoming run={run} />
          </section>
        );
      })}
    </div>
  );
}

function RequestList({ list, incoming, why, run }: { list: MeetRequestPublic[]; incoming?: boolean; why?: Map<string, Pick>; run: Run }) {
  const [contacts, setContacts] = useState<Record<string, string>>({});
  const chat = useAdmin((s) => s.features?.chat);
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {list.map((r) => (
        <li key={r.id} className="relative space-y-2 overflow-hidden rounded-2xl border bg-card p-4 pl-5">
          <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", MEET_UI[r.kind].bar)} />
          <div className="flex flex-wrap items-center gap-2">
            <KindBadge kind={r.kind} label={KIND[r.kind]} prefix={incoming ? "Wants:" : "You asked:"} />
            <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-medium", r.status === "accepted" ? "border border-[var(--ok)] bg-card text-[var(--ok)]" : r.status === "declined" ? "bg-muted text-muted-foreground" : "bg-[#f4b32b]/20 text-[#5a3a00] dark:text-[#f6c86a]")}>
              {STATUS[r.status]}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <LetterAvatar name={r.name} className="size-10" />
            <h3 className="text-lg font-bold">
              {incoming ? "From" : "To"} {r.name}
            </h3>
          </div>
          {r.line && <p className="text-muted-foreground">{r.line}</p>}
          {incoming && r.topics.length > 0 && <p className="text-sm text-muted-foreground">Interests: {r.topics.join(", ")}</p>}
          {!!why?.get(r.id)?.reasons.length && (
            <ul aria-label={`Why ${r.name}’s request was chosen`} className="space-y-1 rounded-xl bg-primary/5 p-3 text-sm">
              {why!.get(r.id)!.reasons.map((x) => (
                <li key={x.text} className="flex items-start gap-2">
                  {x.good ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--ok)]" /> : <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" />}
                  <span>{x.text}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="whitespace-pre-line">{r.message}</p>
          {r.when && <p className="text-sm">Suggested time: {r.when}</p>}
          {r.status === "accepted" && r.contact && (
            <p className="rounded-lg bg-muted p-3">
              <span className="font-bold">How to reach {r.name}:</span> {r.contact}
            </p>
          )}
          {r.status === "accepted" && chat && (
            <Link href={`/chat?t=dm:${r.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-primary px-4 font-bold text-primary hover:bg-primary/10">
              <MessagesSquare aria-hidden className="size-5" /> Chat with {r.name}
            </Link>
          )}
          {incoming && r.status === "pending" && (
            <div className="space-y-2 border-t pt-3">
              <div className="max-w-md">
                <label htmlFor={`rc-${r.id}`} className={label}>
                  How {r.name} can reach you (optional; uses your profile if empty)
                </label>
                <input id={`rc-${r.id}`} value={contacts[r.id] ?? ""} onChange={(e) => setContacts({ ...contacts, [r.id]: e.target.value })} maxLength={160} className={field} />
              </div>
              <div className="flex gap-2">
                <Btn onClick={() => run("PATCH", { id: r.id, action: "accept", contact: contacts[r.id] ?? "" }, `You accepted. ${r.name} can now see how to reach you.`)}>
                  <Check aria-hidden className="size-5" /> Accept
                </Btn>
                <Btn variant="outline" onClick={() => run("PATCH", { id: r.id, action: "decline" }, "Request declined.")}>
                  <X aria-hidden className="size-5" /> Decline
                </Btn>
              </div>
            </div>
          )}
          {!incoming && r.status === "pending" && (
            <Btn variant="ghost" onClick={() => run("PATCH", { id: r.id, action: "cancel" }, "Request canceled.")}>
              Cancel request
            </Btn>
          )}
        </li>
      ))}
    </ul>
  );
}

function Profile({ data, topicsOf, run }: { data: MeetState; topicsOf: { id: string; label: string }[]; run: Run }) {
  const { card, interests } = useApp();
  const myTopics = useMemo(() => interests.map((id) => topicsOf.find((t) => t.id === id)?.label).filter((x): x is string => !!x), [interests, topicsOf]);
  const [f, setF] = useState(data.profile ?? { name: card.name, line: card.line, topics: myTopics, open: [] as MeetKind[], contact: "" });
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "busy" | "done">("idle");
  return (
    <form
      className="space-y-5 rounded-2xl border bg-card p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setPhase("busy");
        const first = !data.profile;
        const ok = await run("POST", { action: "profile", ...f, name: card.name }, first ? "You’re now listed as open to meetings." : "Your meeting profile is updated.");
        if (!ok) return setPhase("idle");
        setPhase("done");
        // Show the check for a moment, then the published offers
        setTimeout(() => {
          router.push(`/meet/offers${first ? "?published=1" : "?saved=1"}`);
          setPhase("idle"); // this page stays alive in the background: Save must be there when they come back
        }, 700);
      }}
    >
      <p className="text-muted-foreground">Your name, one line about you, your topics and what you’re open to are shown to attendees. How to reach you stays private until you accept a request.</p>
      <div>
        <p className={label}>Name</p>
        <AsMe />
      </div>
      <div>
        <label htmlFor="pf-line" className={label}>
          About you (one line)
        </label>
        <input id="pf-line" value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} maxLength={120} placeholder="e.g. PhD student, accessible VR" className={field} />
      </div>
      <fieldset>
        <legend className={label}>Open to (choose one or more)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {MEET_KINDS.map((k) => {
            const ui = MEET_UI[k.id];
            return (
              <label key={k.id} className={cn("flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors has-[:checked]:border-primary", f.open.includes(k.id) && ui.soft)}>
                <input
                  type="checkbox"
                  checked={f.open.includes(k.id)}
                  onChange={(e) => setF({ ...f, open: e.target.checked ? [...f.open, k.id] : f.open.filter((x) => x !== k.id) })}
                  className="mt-1 size-5 accent-[var(--primary)]"
                />
                <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg text-white", ui.bar)}>
                  <ui.icon className="size-5" />
                </span>
                <span>
                  <span className="block font-bold">{k.label}</span>
                  <span className="block text-sm text-muted-foreground">{k.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <p className="text-sm">
        <span className="font-medium">Topics:</span> {f.topics.length ? f.topics.join(", ") : "none (choose your interests in Settings → Profile)"}
      </p>
      <div>
        <label htmlFor="pf-contact" className={label}>
          How to reach you (private until you accept)
        </label>
        <input id="pf-contact" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} maxLength={160} placeholder="Email, phone, or where to find you" className={field} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn type="submit" disabled={phase !== "idle" || !card.name || !f.open.length || !f.contact.trim()} className={cn("transition-all", phase === "done" && "bg-[var(--ok)] text-white")}>
          {phase === "busy" ? (
            <>
              <Loader2 aria-hidden className="size-5 animate-spin" /> Publishing…
            </>
          ) : phase === "done" ? (
            <>
              <Check aria-hidden className="pop-in size-5" /> Published
            </>
          ) : data.profile ? (
            "Save changes"
          ) : (
            "List me as open to meetings"
          )}
        </Btn>
        {data.profile && (
          <Btn type="button" variant="outline" onClick={() => run("POST", { action: "hide" }, "You’re no longer listed. Requests you already have are kept.")}>
            Stop taking requests
          </Btn>
        )}
      </div>
    </form>
  );
}

/** Suggests turning on notifications, so requests for you reach your phone straight away. */
function NotifyHint() {
  const { state, error, enable } = useNotifications();
  if (state !== "off" && !error) return null;
  return <NotifyCard title="Hear about requests right away" text="Get a notification when someone asks to meet you, or accepts your request." error={error} onEnable={enable} />;
}
