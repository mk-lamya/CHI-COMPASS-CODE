"use client";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Globe2, UserRound } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { usePeople } from "@/lib/people";
import { useAdmin, useApp } from "@/lib/store";
import { useHydrated } from "@/components/providers";
import { Loading, PageTitle } from "@/components/ui-bits";
import { regionOf } from "@/lib/community";
import { PersonWork } from "@/components/person-work";

/** Public profile of a CHI presenter, built only from the published programme. */
export default function PersonPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Person />
    </Suspense>
  );
}

function Person() {
  const ready = useHydrated();
  const f = useAdmin((s) => s.features);
  const on = !!(f?.community || f?.directory || f?.researchMatch);
  const { data: p, error } = useProgramme();
  const { data: people, error: peopleError } = usePeople(on);
  const { interests } = useApp();
  const id = Number(useSearchParams().get("id"));
  const person = useMemo(() => people?.find((x) => x.id === id) ?? null, [people, id]);
  const coauthors = useMemo(() => {
    if (!person || !p || !people) return [];
    const byName = new Map(people.map((x) => [x.n, x]));
    const names = new Set(person.c.flatMap((cid) => (p.contentById.get(cid)?.a ?? []).map((a) => a.split("|")[0])));
    names.delete(person.n);
    return [...names].map((n) => byName.get(n)).filter(Boolean).slice(0, 24) as typeof people;
  }, [person, p, people]);

  if (!ready) return <Loading />;
  if (!on)
    return (
      <div className="max-w-2xl">
        <PageTitle title="Profile" icon={UserRound} />
        <p className="rounded-2xl border bg-card p-5">The organizers have not opened the community features yet.</p>
      </div>
    );
  if (error || peopleError) return <Loading error={error ?? peopleError} />;
  if (!p || !people) return <Loading />;
  if (!person)
    return (
      <div className="max-w-2xl">
        <PageTitle title="Profile not found" icon={UserRound} />
        <Link href="/community" className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline">
          <ArrowLeft aria-hidden className="size-5" /> Back to Community
        </Link>
      </div>
    );

  const place = [person.i, person.ci, person.co, person.co && regionOf(person.co)].filter(Boolean).join(" · ");
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/community" className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline">
        <ArrowLeft aria-hidden className="size-5" /> Back to Community
      </Link>
      <PageTitle title={person.n} intro={<span className="inline-flex items-center gap-2"><Globe2 aria-hidden className="size-5 shrink-0" />{place || "Affiliation not listed"}</span>} icon={UserRound} />

      {person.tp.length > 0 && (
        <section aria-labelledby="topics-h">
          <h2 id="topics-h" className="mb-2 text-xl font-bold">Works on</h2>
          <ul className="flex flex-wrap gap-2">
            {person.tp.map((t) => (
              <li key={t} className="rounded-full border px-3 py-1 text-sm font-medium">
                {p.topicById.get(t)?.label ?? t}
                {interests.includes(t) && <span className="ml-1 font-bold text-primary">· shared with you</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="papers-h" className="space-y-3">
        <h2 id="papers-h" className="text-xl font-bold">At {p.meta.name} ({person.c.length})</h2>
        <PersonWork person={person} p={p} />
      </section>

      {coauthors.length > 0 && (
        <section aria-labelledby="co-h">
          <h2 id="co-h" className="mb-2 text-xl font-bold">Co-authors at CHI</h2>
          <ul className="flex flex-wrap gap-2">
            {coauthors.map((x) => (
              <li key={x.id}>
                <Link href={`/community/person?id=${x.id}`} className="inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium hover:bg-muted">
                  {x.n}
                  {x.i && <span className="ml-1 text-muted-foreground">· {x.i}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-muted-foreground">From the public CHI program. No contact details are shown.</p>
    </div>
  );
}
