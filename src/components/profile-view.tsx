"use client";
import Link from "next/link";
import { useMemo } from "react";
import { BadgeCheck, Building2, MessageCircleHeart, UserRound } from "lucide-react";
import { usePeople } from "@/lib/people";
import { PersonWork } from "./person-work";
import { confirmedText } from "./email-verify";
import type { Indexed } from "@/lib/programme";
import { useApp, type Card, GENDERS } from "@/lib/store";
import { CONNECT_OPTIONS } from "@/lib/card";
import { score } from "@/lib/recommend";
import { traits } from "@/lib/energy";
import { LetterAvatar } from "./avatar";
import { cn } from "@/lib/utils";
import { SessionCard, TopicChips } from "./session-card";

/** Someone's profile: who they are, how they like to connect, and what you have in common. */
export function ProfileView({ card, p, label, badge, children }: { card: Card; p: Indexed; label: string; /** confirmed email domain, not in the program, or not confirmed */ badge?: { domain: string | null; guest: boolean }; /** actions under the details */ children?: React.ReactNode }) {
  const interests = useApp((s) => s.interests);
  const { data: people } = usePeople(!!card.person);
  const person = card.person ? (people?.find((x) => x.id === card.person) ?? null) : null;
  const theirs = useMemo(() => card.topics.filter((t) => p.topicById.has(t)), [p, card]);
  const shared = theirs.filter((t) => interests.includes(t));
  const together = useMemo(() => {
    const a = new Set(interests);
    const b = new Set(theirs);
    return p.sessions
      .filter((s) => traits(s, p).kind !== "break")
      .map((s) => ({ s, sc: Math.min(score(s, a, p), score(s, b, p)) }))
      .filter((x) => x.sc > 0)
      .sort((x, y) => y.sc - x.sc)
      .slice(0, 5)
      .map((x) => x.s);
  }, [p, interests, theirs]);
  const prefs = CONNECT_OPTIONS.filter((o) => card.connect.includes(o.id));

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section aria-labelledby="who" className="rounded-2xl border-2 border-primary p-6 lg:sticky lg:top-24">
        <LetterAvatar name={card.name || "A"} className="mb-4 size-20 text-4xl" />
        <p className="text-sm font-bold text-primary uppercase">{label}</p>
        <h1 id="who" className="text-3xl font-bold">
          {card.name || "A fellow attendee"}
          {card.gender !== "unspecified" && <span className="ml-2 text-lg font-normal text-muted-foreground">({GENDERS.find((g) => g.id === card.gender)?.label})</span>}
        </h1>
        {badge && (
          <p className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold", badge.domain ? "border border-[var(--ok)] bg-card text-[var(--ok)]" : "bg-muted")}>
            {badge.domain ? <BadgeCheck aria-hidden className="size-4" /> : <UserRound aria-hidden className="size-4" />}
            {badge.domain ? confirmedText(badge.domain) : badge.guest ? "Attendee · not in the program" : "Name not confirmed"}
          </p>
        )}
        {person && (
          <p className="mt-1 flex items-start gap-2 text-muted-foreground">
            <Building2 aria-hidden className="mt-1 size-4 shrink-0" /> {[person.i, person.ci, person.co].filter(Boolean).join(", ") || "Affiliation not listed"}
          </p>
        )}
        {card.line && (
          <p className="mt-2 text-lg">
            <span className="font-bold">Ask me about: </span>
            {card.line}
          </p>
        )}
        <div className="mt-4">
          <TopicChips ids={theirs} p={p} highlight={new Set(interests)} />
        </div>
        {prefs.length > 0 && (
          <>
            <h2 className="mt-5 inline-flex items-center gap-2 font-bold">
              <MessageCircleHeart aria-hidden className="size-5 text-primary" /> How they like to connect
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-6">
              {prefs.map((o) => (
                <li key={o.id}>{o.label}</li>
              ))}
            </ul>
          </>
        )}
        {children}
        {person && <p className="mt-6 text-sm text-muted-foreground">Affiliation and papers come from the public CHI program. {badge?.domain ? "Their name was confirmed with ORCID, a work email or their registration." : "The app can’t check who is using this code."}</p>}
      </section>

      <div className="space-y-8">
      {person && (
        <section aria-labelledby="work" className="space-y-3">
          <h2 id="work" className="text-2xl font-bold">
            At {p.meta.name} ({person.c.length})
          </h2>
          <PersonWork person={person} p={p} />
        </section>
      )}
      <section aria-labelledby="common" className="space-y-3">
        <h2 id="common" className="text-2xl font-bold">
          What you have in common
        </h2>
        {interests.length === 0 ? (
          <p>
            <Link href="/start#interests" className="font-bold text-primary underline">
              Pick your interests
            </Link>{" "}
            to see what you share.
          </p>
        ) : !theirs.length ? (
          <p className="text-lg">They haven’t shared any topics.</p>
        ) : shared.length ? (
          <p className="text-lg">
            You share {shared.length} topic{shared.length > 1 ? "s" : ""}: <strong>{shared.map((t) => p.topicById.get(t)?.label).join(", ")}</strong>.
          </p>
        ) : (
          <p className="text-lg">No shared topics. A perfect chance to learn something new from each other.</p>
        )}
        {together.length > 0 && (
          <>
            <h3 className="pt-2 text-xl font-bold">Sessions you might both enjoy</h3>
            <ul className="grid gap-4 2xl:grid-cols-2">
              {together.map((s) => (
                <li key={s.id}>
                  <SessionCard s={s} p={p} headingLevel={4} compact />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      </div>
    </div>
  );
}
