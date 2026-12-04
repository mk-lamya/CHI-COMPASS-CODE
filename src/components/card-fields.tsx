"use client";
import type { Topic } from "@/lib/types";
import { useApp, GENDERS, asGender, type Card } from "@/lib/store";
import { CONNECT_OPTIONS } from "@/lib/card";
import { TopicPicker } from "./ui-bits";
import { LineField } from "./line-field";
import { DiscoverTopics } from "./discover-topics";
import { NameField } from "./name-field";

/**
 * What a card needs before the Connect features open: a full name (an author's or keynote's from the CHI program with a
 * confirmed email, or their own if they aren't in the program), an interest and one way to connect.
 * Returns the missing parts in plain words ([] = complete).
 */
export const nameReady = (card: Card) => (card.outside ? card.name.trim().length >= 3 : !!card.person && card.verified?.person === card.person);
export function cardMissing(card: Card): string[] {
  const named = card.outside ? card.name.trim().length >= 3 : !!card.name.trim() && !!card.person;
  return [!named ? "your full name" : !nameReady(card) && "confirming it’s you", !card.topics.length && "at least one interest", !card.connect.length && "how you like to connect"].filter(Boolean) as string[];
}
export const useCardComplete = () => cardMissing(useApp((s) => s.card)).length === 0;

/**
 * The profile's fields, shared by Profile and the last step of Get started. Get started has already asked for the
 * interests, so it leaves them out (withTopics = false).
 */
export function CardFields({ topics, idPrefix = "", withTopics = true }: { topics: Topic[]; idPrefix?: string; withTopics?: boolean }) {
  const interests = useApp((s) => s.interests);
  const toggleInterest = useApp((s) => s.toggleInterest);
  const card = useApp((s) => s.card);
  const setCard = useApp((s) => s.setCard);
  const id = (x: string) => idPrefix + x;
  const toggleConnect = (c: string) => setCard({ connect: card.connect.includes(c) ? card.connect.filter((x) => x !== c) : [...card.connect, c] });
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <NameField id={id("name")} />
        {/* Lined up with Full name, which sits under the "I'm not in the program" checkbox (44px + 12px gap) */}
        <div className="sm:pt-14">
          <label htmlFor={id("gender")} className="mb-1 block font-bold">
            Gender
          </label>
          <select id={id("gender")} value={card.gender} onChange={(e) => setCard({ gender: asGender(e.target.value) })} className="min-h-11 w-full rounded-lg border-2 bg-background px-3">
            {GENDERS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <LineField id={id("line")} />
      {withTopics && (
        <fieldset>
          <legend className="mb-1 font-bold">My interests: {interests.length} selected</legend>
          <p className="mb-2 text-sm text-muted-foreground">They pick your sessions and show on your profile (the first 5).</p>
          <TopicPicker topics={topics} selected={interests} collapsedCount={9} onToggle={toggleInterest} />
        </fieldset>
      )}
      {withTopics && <DiscoverTopics topics={topics} />}
      <fieldset>
        <legend className="mb-1 font-bold">How I like to connect</legend>
        <p className="mb-2 text-sm text-muted-foreground">
          Shown on your profile so people know how to approach you. Choose at least one to open Connect. It doesn’t change your sessions or your energy.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {CONNECT_OPTIONS.map((o) => (
            <label key={o.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10">
              <input type="checkbox" checked={card.connect.includes(o.id)} onChange={() => toggleConnect(o.id)} className="mt-1 size-5 accent-[var(--primary)]" />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
