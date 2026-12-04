"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookmarkCheck, BookmarkPlus, Globe2, LogOut, MapPin, Search, UserPlus, Users } from "lucide-react";
import { useProgramme, type Indexed } from "@/lib/programme";
import { usePeople, type Presenter } from "@/lib/people";
import { useAdmin, useApp } from "@/lib/store";
import { deviceKey } from "@/components/connect/common";
import { useHydrated } from "@/components/providers";
import { Btn, Loading, PageTitle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { type GraphPerson } from "@/components/community/interest-graph";
import { InterestMap } from "@/components/community/interest-map";
import { REGIONS, regionOf, type CommunityProfile } from "@/lib/community";
import { isMatchWord, matchResearch, matchedAuthors } from "@/lib/match";
import { CONNECT_OPTIONS } from "@/lib/card";
import { fmtDay, fmtTime } from "@/lib/format";
import { nameReady } from "@/components/card-fields";
import { cn } from "@/lib/utils";

type Tab = "people" | "research" | "directory";
const LOCAL = "chi-compass-community"; // this device's community key and extra profile fields

type Local = { key: string; joined: boolean; institution: string; country: string };
const readLocal = (): Local => {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL) ?? "null");
    if (v?.key) return v;
  } catch {}
  return { key: crypto.randomUUID() + crypto.randomUUID(), joined: false, institution: "", country: "" };
};
const saveLocal = (l: Local) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(l));
  } catch {}
};

/** Where and when a paper is presented. */
function where(contentId: number, p: Indexed, h24: boolean) {
  const c = p.contentById.get(contentId);
  const s = c?.s.map((id) => p.sessionById.get(id)).find(Boolean);
  if (!s) return null;
  return { s, text: `${fmtDay(p.dayOf(s.st))}, ${fmtTime(s.st, p.meta.tz, h24)} · ${s.r != null ? p.roomById.get(s.r)?.n ?? "" : ""}` };
}

export default function CommunityPage() {
  const ready = useHydrated();
  const features = useAdmin((s) => s.features);
  const { data: p, error } = useProgramme();
  const tabs = useMemo(
    () =>
      (
        [
          ["people", "People like you", features?.community],
          ["research", "Research match", features?.researchMatch],
          ["directory", "Directory", features?.directory],
        ] as [Tab, string, boolean][]
      ).filter((t) => t[2]),
    [features]
  );
  const [tab, setTab] = useState<Tab | null>(null);
  const current = tab && tabs.some((t) => t[0] === tab) ? tab : tabs[0]?.[0] ?? null;
  const { data: people, error: peopleError } = usePeople(current === "research" || current === "directory" || (current === "people" && !!features?.community));

  if (!ready || (!p && !error)) return <Loading error={error} />;
  if (!current)
    return (
      <div className="max-w-2xl">
        <PageTitle title="Community" intro="Meet people who share your interests." icon={Users} />
        <p className="rounded-2xl border bg-card p-5">The organizers have not opened the community features yet. Check back during the conference.</p>
      </div>
    );

  return (
    <div>
      <PageTitle title="Community" intro="Find the people and the work closest to yours, among thousands of attendees." icon={Users} />
      <PageBanner id="tab-community" alt="Conference attendees with name badges chatting during a coffee break" focus="upper" />
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Community sections" data-tour="community-tabs" className="mb-6 flex flex-wrap gap-2">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              id={`tab-${id}`}
              aria-selected={current === id}
              aria-controls={`panel-${id}`}
              onClick={() => setTab(id)}
              className={cn("min-h-11 rounded-lg border px-4 font-medium", current === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div role={tabs.length > 1 ? "tabpanel" : undefined} id={`panel-${current}`} aria-labelledby={tabs.length > 1 ? `tab-${current}` : undefined}>
        {current === "people" && p && <PeopleLikeYou p={p} presenters={people} />}
        {current === "research" && p && <ResearchMatch p={p} />}
        {current === "directory" && <Directory p={p} people={people} error={peopleError} community={!!features?.community} />}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- People like you */
function PeopleLikeYou({ p, presenters }: { p: Indexed; presenters: Presenter[] | null }) {
  const { interests, card, prefs } = useApp();
  const [local, setLocal] = useState<Local>(readLocal);
  const [members, setMembers] = useState<CommunityProfile[]>([]);
  const [status, setStatus] = useState("");
  const myTopics = card.topics.length ? card.topics : interests;

  const refresh = () =>
    fetch("/api/community", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then(setMembers)
      .catch(() => {});
  useEffect(() => {
    void refresh();
  }, []);

  const join = async () => {
    setStatus("Saving…");
    const body = { key: local.key, name: card.name, gender: card.gender, line: card.line, topics: myTopics, connect: card.connect, institution: local.institution, country: local.country };
    const res = await fetch("/api/community", { method: "POST", headers: { "Content-Type": "application/json", "x-device-key": deviceKey() }, body: JSON.stringify(body) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    if (res?.ok) {
      const next = { ...local, joined: true };
      setLocal(next);
      saveLocal(next);
      setStatus("You are on the community map. Others with your interests can now find you.");
      void refresh();
    } else setStatus(d?.error ?? "Could not join. Try again.");
  };
  const leave = async () => {
    await fetch("/api/community", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: local.key }) }).catch(() => {});
    const next = { ...local, joined: false };
    setLocal(next);
    saveLocal(next);
    setStatus("You left the community. Your profile was deleted.");
    void refresh();
  };

  // Rank everyone by shared topics (and research-line words for presenters)
  const byName = useMemo(() => new Map((presenters ?? []).map((x) => [x.n, x.id])), [presenters]);
  const ranked = useMemo(() => {
    const mine = new Set(myTopics);
    const attendees: (GraphPerson & { m: CommunityProfile })[] = members
      .filter((m) => !(local.joined && m.name === card.name && m.line === card.line))
      .map((m) => ({ key: "a" + m.id, name: m.name, topics: m.topics, kind: "attendee" as const, score: m.topics.filter((t) => mine.has(t)).length * 2 + 1, sub: [m.institution, m.country].filter(Boolean).join(", "), href: `#att-${m.id}`, m }));
    const lineMatch = card.line ? new Map(matchResearch(card.line, p, 60).flatMap((x) => x.content.a.map((a) => [a.split("|")[0], x.score] as const))) : new Map<string, number>();
    const pres: (GraphPerson & { pr: Presenter })[] = (presenters ?? [])
      .map((pr) => ({ key: "p" + pr.id, name: pr.n, topics: pr.tp, kind: "presenter" as const, score: pr.tp.filter((t) => mine.has(t)).length + (lineMatch.get(pr.n) ?? 0) / 4, pr }))
      .filter((x) => x.score >= 1)
      .sort((a, b) => b.score - a.score)
      .slice(0, 60)
      .map((x) => {
        // Clicking a presenter: their paper (DOI) and the first author’s profile
        const c = p.contentById.get(x.pr.c[0]);
        const first = c?.a[0]?.split("|")[0];
        const fid = (first && byName.get(first)) ?? x.pr.id;
        return { ...x, sub: [x.pr.i, x.pr.co].filter(Boolean).join(", "), paper: c ? { title: c.t, url: c.doi } : undefined, self: `/community/person?id=${x.pr.id}`, profile: fid !== x.pr.id ? `/community/person?id=${fid}` : undefined };
      });
    return { attendees: attendees.filter((a) => a.score > 1).sort((a, b) => b.score - a.score), pres };
  }, [members, presenters, myTopics, card.line, card.name, local.joined, p, byName]);

  const shared = (topics: string[]) => topics.filter((t) => myTopics.includes(t)).map((t) => p.topicById.get(t)?.label).filter(Boolean) as string[];

  return (
    <div className="space-y-8">
      <section aria-labelledby="join-h" className="rounded-2xl border bg-card p-5">
        <h2 id="join-h" className="flex items-center gap-2 text-xl font-bold">
          <UserPlus aria-hidden className="size-6 text-primary" /> {local.joined ? "You are on the community map" : "Join the community map"}
        </h2>
        <p className="mt-1 text-muted-foreground">
          Optional. Your name, interests and the line from <Link href="/card" className="font-medium text-primary underline">your profile</Link> become visible to other attendees, so people working on similar things can find you. No email or phone number is ever shared, and you can leave at any time.
        </p>
        {!nameReady(card) ? (
          <p className="mt-3 font-medium">
            First choose your full name in <Link href="/card" className="text-primary underline">your profile</Link>.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-bold">University or organization (optional)</span>
              <input value={local.institution} onChange={(e) => setLocal({ ...local, institution: e.target.value })} className="min-h-11 w-full rounded-lg border-2 bg-background px-3" />
            </label>
            <label className="block">
              <span className="mb-1 block font-bold">Country (optional)</span>
              <input value={local.country} onChange={(e) => setLocal({ ...local, country: e.target.value })} autoComplete="country-name" className="min-h-11 w-full rounded-lg border-2 bg-background px-3" />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Btn onClick={join} className="rounded-full">
                <UserPlus aria-hidden className="size-5" /> {local.joined ? "Update my profile" : "Join with my profile"}
              </Btn>
              {local.joined && (
                <Btn variant="outline" onClick={leave} className="rounded-full">
                  <LogOut aria-hidden className="size-5" /> Leave and delete my profile
                </Btn>
              )}
            </div>
          </div>
        )}
        <p role="status" className="mt-3 font-medium empty:hidden">
          {status}
        </p>
      </section>

      {myTopics.length === 0 ? (
        <p className="rounded-2xl border bg-card p-5">
          Pick a few interests in <Link href="/settings" className="font-medium text-primary underline">Settings</Link> to see the people closest to you.
        </p>
      ) : (
        <>
          <InterestMap me={myTopics} people={[...ranked.attendees, ...ranked.pres]} topics={p.topics} />
          <section aria-labelledby="meet-h" className="space-y-4">
            <h2 id="meet-h" className="text-2xl font-bold">
              People to meet
            </h2>
            {ranked.attendees.length > 0 && (
              <ul className="grid gap-3 lg:grid-cols-2" aria-label="Attendees who share your interests">
                {ranked.attendees.slice(0, 12).map(({ m }) => (
                  <li key={m.id} id={`att-${m.id}`} className="scroll-mt-24 space-y-2 rounded-2xl border bg-card p-4">
                    <p className="text-lg font-bold">
                      {m.name} {m.gender && m.gender !== "unspecified" && <span className="text-sm font-normal text-muted-foreground">({m.gender === "male" ? "Male" : "Female"})</span>}
                      <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle text-xs font-bold text-accent-foreground">Attendee</span>
                    </p>
                    {(m.institution || m.country) && <p className="text-sm text-muted-foreground">{[m.institution, m.country].filter(Boolean).join(" · ")}</p>}
                    {m.line && <p>“{m.line}”</p>}
                    <p className="text-sm">
                      <span className="font-bold">You share: </span>
                      {shared(m.topics).join(", ")}
                    </p>
                    {m.connect.length > 0 && (
                      <p className="text-sm text-muted-foreground">
                        {m.connect.map((c) => CONNECT_OPTIONS.find((o) => o.id === c)?.label).filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <h3 className="text-lg font-bold">Presenters working on your topics</h3>
            {!presenters ? (
              <p className="text-muted-foreground">Loading presenters…</p>
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2" aria-label="Presenters who share your interests">
                {ranked.pres.slice(0, 8).map(({ pr }) => {
                  const w = where(pr.c[0], p, prefs.clock24);
                  return (
                    <li key={pr.id} className="space-y-1 rounded-2xl border bg-card p-4">
                      <p className="text-lg font-bold">
                        <Link href={`/community/person?id=${pr.id}`} className="underline decoration-2 underline-offset-4 hover:text-primary">
                          {pr.n}
                        </Link>
                      </p>
                      <p className="text-sm text-muted-foreground">{[pr.i, pr.co].filter(Boolean).join(" · ")}</p>
                      <p className="text-sm">
                        <span className="font-bold">Presenting: </span>
                        {p.contentById.get(pr.c[0])?.t}
                      </p>
                      {w && <p className="text-sm text-muted-foreground">{w.text}</p>}
                      <p className="text-sm">
                        <span className="font-bold">You share: </span>
                        {shared(pr.tp).join(", ")}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Research match */
function ResearchMatch({ p }: { p: Indexed }) {
  const { card, saved, toggleSaved, prefs } = useApp();
  const [text, setText] = useState(card.line);
  const [query, setQuery] = useState(card.line);
  const matches = useMemo(() => matchResearch(query, p, 12), [query, p]);
  const authors = useMemo(() => matchedAuthors(matches, 8), [matches]);

  const mark = (s: string, terms: string[]) =>
    s.split(/(\s+)/).map((w, i) =>
      isMatchWord(w, terms) ? (
        <mark key={i} className="rounded bg-accent px-0.5 text-accent-foreground">
          {w}
        </mark>
      ) : (
        w
      )
    );

  return (
    <div className="space-y-6">
      <form
        className="space-y-3 rounded-2xl border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(text);
        }}
      >
        <label htmlFor="research" className="block text-lg font-bold">
          What are you working on?
        </label>
        <p id="research-hint" className="text-sm text-muted-foreground">
          A few words or a sentence, for example “missing modality in recommender systems”. We look for papers presented at {p.meta.name} that are closest to it. This stays on your device.
        </p>
        <textarea
          id="research"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={300}
          aria-describedby="research-hint"
          className="w-full rounded-lg border-2 bg-background p-3"
        />
        <Btn type="submit" disabled={!text.trim()} className="rounded-full">
          <Search aria-hidden className="size-5" /> Find matching work
        </Btn>
      </form>

      {query.trim() && (
        <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
          <section aria-labelledby="papers-h" className="space-y-3">
            <h2 id="papers-h" className="text-2xl font-bold">
              Closest papers {matches.length > 0 && <span className="text-base font-normal text-muted-foreground">({matches.length})</span>}
            </h2>
            {matches.length === 0 && <p className="text-muted-foreground">No close match yet. Try other words or a shorter description.</p>}
            <ol className="space-y-3">
              {matches.map((m) => {
                const w = where(m.content.id, p, prefs.clock24);
                const isSaved = w ? saved.includes(w.s.id) : false;
                return (
                  <li key={m.content.id} className="space-y-2 rounded-2xl border bg-card p-4">
                    <p className="text-lg font-bold">{mark(m.content.t, m.terms)}</p>
                    {m.content.a.length > 0 && <p className="text-sm text-muted-foreground">{m.content.a.slice(0, 4).map((a) => a.split("|")[0]).join(", ")}{m.content.a.length > 4 ? " and others" : ""}</p>}
                    {m.content.sum && <p className="text-sm">{mark(m.content.sum, m.terms)}</p>}
                    {w && (
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-sm font-medium">{w.text}</p>
                        <button type="button" onClick={() => toggleSaved(w.s.id)} aria-pressed={isSaved} className="inline-flex min-h-11 items-center gap-1 rounded-full border px-3 text-sm font-bold hover:bg-muted">
                          {isSaved ? <BookmarkCheck aria-hidden className="size-4" /> : <BookmarkPlus aria-hidden className="size-4" />}
                          {isSaved ? "In my plan" : "Add to my plan"}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
          {authors.length > 0 && (
            <section aria-labelledby="authors-h" className="space-y-3">
              <h2 id="authors-h" className="text-2xl font-bold">
                People to talk to
              </h2>
              <p className="text-sm text-muted-foreground">Authors of the closest papers. Their talk is a good moment to say hello.</p>
              <ul className="space-y-2">
                {authors.map((a) => (
                  <li key={a.name} className="rounded-xl border bg-card p-3">
                    <p className="font-bold">{a.name}</p>
                    {a.inst && <p className="text-sm text-muted-foreground">{a.inst}</p>}
                    <p className="text-sm">
                      {a.papers} matching {a.papers === 1 ? "paper" : "papers"}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Directory */
function Directory({ p, people, error, community }: { p: Indexed | null; people: Presenter[] | null; error: string | null; community: boolean }) {
  const { prefs } = useApp();
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [shown, setShown] = useState(20);
  const [members, setMembers] = useState<CommunityProfile[]>([]);
  useEffect(() => {
    if (!community) return;
    fetch("/api/community", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then(setMembers)
      .catch(() => {});
  }, [community]);

  const countries = useMemo(() => [...new Set([...(people ?? []).map((x) => x.co), ...members.map((m) => m.country)].filter(Boolean))].sort(), [people, members]);
  const results = useMemo(() => {
    if (!people) return [];
    const needle = q.trim().toLowerCase();
    const okPlace = (co: string) => (!country || co === country) && (!region || regionOf(co) === region);
    const okText = (...s: string[]) => !needle || s.some((x) => x.toLowerCase().includes(needle));
    const a = members.filter((m) => okPlace(m.country) && okText(m.name, m.institution)).map((m) => ({ kind: "attendee" as const, id: "a" + m.id, m }));
    const pr = people.filter((x) => okPlace(x.co) && okText(x.n, x.i, x.ci)).map((x) => ({ kind: "presenter" as const, id: "p" + x.id, x }));
    return [...a, ...pr];
  }, [people, members, q, country, region]);

  if (error) return <p role="alert">{error}. Check your connection and reload the page.</p>;
  if (!people || !p) return <Loading />;
  return (
    <div className="space-y-5">
      <form role="search" className="grid gap-3 rounded-2xl border bg-card p-5 md:grid-cols-[2fr_1fr_1fr]" onSubmit={(e) => e.preventDefault()}>
        <label className="block">
          <span className="mb-1 block font-bold">Name or university</span>
          <span className="relative block">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => (setQ(e.target.value), setShown(20))} placeholder="e.g. Kyoto, Sorbonne, Jane Doe" className="min-h-11 w-full rounded-lg border-2 bg-background pr-3 pl-10" />
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block font-bold">Region</span>
          <select value={region} onChange={(e) => (setRegion(e.target.value), setCountry(""), setShown(20))} className="min-h-11 w-full rounded-lg border-2 bg-background px-3">
            <option value="">All regions</option>
            {REGIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-bold">Country</span>
          <select value={country} onChange={(e) => (setCountry(e.target.value), setShown(20))} className="min-h-11 w-full rounded-lg border-2 bg-background px-3">
            <option value="">All countries</option>
            {countries.filter((c) => !region || regionOf(c) === region).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </form>
      <p role="status" className="font-medium">
        {results.length.toLocaleString()} {results.length === 1 ? "person" : "people"}
        {region || country ? ` in ${country || region}` : ""}
      </p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {results.slice(0, shown).map((r) =>
          r.kind === "attendee" ? (
            <li key={r.id} className="space-y-1 rounded-2xl border bg-card p-4">
              <p className="text-lg font-bold">
                {r.m.name}
                <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle text-xs font-bold text-accent-foreground">Attendee</span>
              </p>
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin aria-hidden className="size-4" /> {[r.m.institution, r.m.country, r.m.country && regionOf(r.m.country)].filter(Boolean).join(" · ") || "Location not shared"}
              </p>
              {r.m.line && <p>“{r.m.line}”</p>}
            </li>
          ) : (
            <li key={r.id} className="space-y-1 rounded-2xl border bg-card p-4">
              <p className="text-lg font-bold">
                <Link href={`/community/person?id=${r.x.id}`} className="underline decoration-2 underline-offset-4 hover:text-primary">
                  {r.x.n}
                </Link>
              </p>
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <Globe2 aria-hidden className="size-4 shrink-0" /> {[r.x.i, r.x.ci, r.x.co, r.x.co && regionOf(r.x.co)].filter(Boolean).join(" · ")}
              </p>
              <ul className="space-y-1 pt-1 text-sm">
                {r.x.c.slice(0, 3).map((cid) => {
                  const w = where(cid, p, prefs.clock24);
                  return (
                    <li key={cid}>
                      <span className="font-medium">{p.contentById.get(cid)?.t}</span>
                      {w && <span className="block text-muted-foreground">{w.text}</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          )
        )}
      </ul>
      {results.length > shown && (
        <Btn variant="outline" onClick={() => setShown(shown + 40)} className="rounded-full">
          Show more people
        </Btn>
      )}
    </div>
  );
}
