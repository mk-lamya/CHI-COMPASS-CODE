"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Compass, Dices, Info, LayoutGrid, Route, Search, Shuffle } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { matchedTopics, serendipity, steppingStones, topicCounts } from "@/lib/recommend";
import { traits, type Kind } from "@/lib/energy";
import { KindFilter } from "@/components/kind-filter";
import { KindGroup } from "@/components/kind-group";
import { useHydrated } from "@/components/providers";
import { SessionCard } from "@/components/session-card";
import { Btn, Loading, PageTitle, TopicPicker } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "surprise", label: "Surprise me", icon: Dices },
  { id: "stones", label: "Stepping stones", icon: Route },
  { id: "topics", label: "Topics", icon: LayoutGrid },
  { id: "search", label: "Search", icon: Search },
] as const;
type Tab = (typeof TABS)[number]["id"];
const KINDS: Kind[] = ["keynote", "talks", "workshop", "posters", "social", "other"];

function Explain({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex max-w-3xl items-start gap-2 rounded-xl border bg-card p-3 text-sm">
      <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" /> <span>{children}</span>
    </p>
  );
}

export default function Explore() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const { interests, discover, needs } = useApp();
  const kinds = needs.kinds;
  const [tab, setTab] = useState<Tab>("surprise");
  const [seed, setSeed] = useState(0);
  const [topic, setTopic] = useState<string[]>([]);
  const [q, setQ] = useState("");

  const surprises = useMemo(() => (p ? serendipity(interests, p, `${new Date().toDateString()}-${seed}`, 3, kinds, discover) : []), [p, interests, seed, kinds, discover]);
  const stones = useMemo(() => (p ? steppingStones(interests, p, 12, kinds) : []), [p, interests, kinds]);
  const counts = useMemo(() => (p ? topicCounts(p) : {}), [p]);
  const byTopic = useMemo(
    () => (p && topic[0] ? p.sessions.filter((s) => s.tp.includes(topic[0]) && traits(s, p).kind !== "break").sort((a, b) => a.st - b.st) : []),
    [p, topic]
  );
  // Topic results by category: all of them, or only the categories chosen in the filter (ones this topic has)
  const [topicKind, setTopicKind] = useState<Kind[]>([]);
  const topicGroups = useMemo(
    () => (p ? KINDS.map((k) => ({ k, rows: byTopic.filter((s) => traits(s, p).kind === k) })).filter((g) => g.rows.length) : []),
    [p, byTopic]
  );
  const topicKinds = topicKind.filter((k) => topicGroups.some((g) => g.k === k));
  const topicShown = topicKinds.length ? topicGroups.filter((g) => topicKinds.includes(g.k)) : topicGroups;
  // Stepping stones, the same way: by category, all or only the chosen ones (best matches first inside each)
  const [stoneKind, setStoneKind] = useState<Kind[]>([]);
  const stoneGroups = useMemo(
    () => (p ? KINDS.map((k) => ({ k, rows: stones.filter((s) => traits(s, p).kind === k) })).filter((g) => g.rows.length) : []),
    [p, stones]
  );
  const stoneKinds = stoneKind.filter((k) => stoneGroups.some((g) => g.k === k));
  const stoneShown = stoneKinds.length ? stoneGroups.filter((g) => stoneKinds.includes(g.k)) : stoneGroups;
  const results = useMemo(() => {
    if (!p || q.trim().length < 3) return [];
    const needle = q.trim().toLowerCase();
    const hits = new Set<number>();
    for (const s of p.sessions) if (s.n.toLowerCase().includes(needle)) hits.add(s.id);
    for (const c of p.contents)
      if (c.t.toLowerCase().includes(needle) || c.a.some((a) => a.toLowerCase().includes(needle))) c.s.forEach((id) => hits.add(id));
    return [...hits].slice(0, 30).map((id) => p.sessionById.get(id)!).filter(Boolean);
  }, [p, q]);

  if (!p || !ready) return <Loading error={error} />;
  const mine = new Set(interests);

  return (
    <div>
      <PageTitle title="Explore" intro="Sessions you might not find on your own." icon={Compass} />
      <PageBanner id="tab-explore" alt="Researchers talking in front of posters at a poster session" />

      <div role="tablist" aria-label="Ways to explore" data-tour="explore-tabs" className="scroll-row -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => {
              const i = TABS.findIndex((x) => x.id === tab);
              const n = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (n) {
                const next = TABS[(i + n + TABS.length) % TABS.length].id;
                setTab(next);
                document.getElementById(`tab-${next}`)?.focus();
              }
            }}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-medium",
              tab === t.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
            )}
          >
            <t.icon aria-hidden className="size-4" />
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="outline-none">
        {tab === "surprise" && (
          <div className="space-y-4">
            <Explain>
              {discover.length ? (
                <>
                  Three sessions picked at random from the topics you want to discover: <strong>{discover.map((t) => p.topicById.get(t)?.label).filter(Boolean).join(", ")}</strong>.
                </>
              ) : (
                <>
                  Three sessions picked at random from topics you did <strong>not</strong> choose, so you see something outside your bubble.
                </>
              )}{" "}
              They change every day; Shuffle picks three others. <Link href="/card#discover" className="font-bold text-primary underline">{discover.length ? "Change the topics" : "Choose up to 3 topics to discover"}</Link>
            </Explain>
            <Btn variant="outline" onClick={() => setSeed(seed + 1)} className="rounded-full">
              <Shuffle aria-hidden className="size-5" /> Shuffle
            </Btn>
            <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3" aria-live="polite">
              {surprises.map((s) => (
                <li key={s.id}>
                  <SessionCard
                    s={s}
                    p={p}
                    reason={discover.some((t) => s.tp.includes(t)) ? "A topic you want to discover" : "Outside your usual topics"}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === "stones" && (
          <div className="space-y-4">
            <Explain>
              Sessions that mix a topic you know with one that’s new to you, best matches first. You arrive with something familiar and leave with something new.
            </Explain>
            {!interests.length && <p className="font-medium">Pick your interests first (Settings → Profile).</p>}
            {stoneGroups.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                {stoneGroups.length > 1 && (
                  <KindFilter kinds={stoneGroups.map((g) => g.k)} counts={Object.fromEntries(stoneGroups.map((g) => [g.k, g.rows.length]))} value={stoneKinds} onChange={setStoneKind} />
                )}
                <p role="status" className="text-muted-foreground">
                  {stoneShown.reduce((n, g) => n + g.rows.length, 0)} sessions, by category
                </p>
              </div>
            )}
            <div className="space-y-6">
              {stoneShown.map((g) => (
                <KindGroup
                  key={g.k}
                  kind={g.k}
                  rows={g.rows}
                  p={p}
                  reason={(s) => {
                    const known = matchedTopics(s, mine);
                    const fresh = s.tp.filter((t) => !mine.has(t));
                    return `From ${known.map((t) => p.topicById.get(t)?.label).filter(Boolean).join(" and ") || "your topics"} to ${p.topicById.get(fresh[0])?.label ?? "something new"}`;
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {tab === "topics" && (
          <div className="space-y-6">
            <TopicPicker topics={p.topics} selected={topic} onToggle={(id) => setTopic(topic[0] === id ? [] : [id])} counts={counts} collapsedCount={9} />
            {topic[0] && (
              <section aria-labelledby="topic-h" className="space-y-3">
                <h2 id="topic-h" className="text-2xl font-bold">
                  {p.topicById.get(topic[0])?.label}
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  {topicGroups.length > 1 && (
                    <KindFilter kinds={topicGroups.map((g) => g.k)} counts={Object.fromEntries(topicGroups.map((g) => [g.k, g.rows.length]))} value={topicKinds} onChange={setTopicKind} />
                  )}
                  <p role="status" className="text-muted-foreground">
                    {topicShown.reduce((n, g) => n + g.rows.length, 0)} sessions, by category
                  </p>
                </div>
                <div className="space-y-6">
                  {topicShown.map((g) => (
                      <KindGroup key={`${topic[0]}-${g.k}`} kind={g.k} rows={g.rows} p={p} />
                    ))}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === "search" && (
          <div className="space-y-4">
            <label htmlFor="q" className="block font-bold">
              Search sessions, papers, authors
            </label>
            <div className="relative max-w-xl">
              <Search aria-hidden className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
              <input
                id="q"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="min-h-11 w-full rounded-lg border-2 bg-background py-2 pr-3 pl-10"
                placeholder="e.g. haptics, older adults, a name…"
              />
            </div>
            <p role="status" className="text-sm text-muted-foreground">
              {q.trim().length < 3 ? "Type at least 3 characters." : `${results.length} session${results.length === 1 ? "" : "s"} found`}
            </p>
            <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {results.map((s) => (
                <li key={s.id}>
                  <SessionCard s={s} p={p} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
