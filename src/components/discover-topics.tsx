"use client";
import { Telescope } from "lucide-react";
import type { Topic } from "@/lib/types";
import { DISCOVER_MAX, useApp } from "@/lib/store";
import { TopicPicker } from "./ui-bits";

/** Up to three topics outside the attendee's field that they would like to discover. */
export function DiscoverTopics({ topics, counts }: { topics: Topic[]; counts?: Record<string, number> }) {
  const interests = useApp((s) => s.interests);
  const discover = useApp((s) => s.discover);
  const toggle = useApp((s) => s.toggleDiscover);
  return (
    <fieldset id="discover" className="rounded-2xl border-2 border-dashed border-primary/50 p-5">
      <legend className="flex items-center gap-2 px-2 text-xl font-bold">
        <Telescope aria-hidden className="size-6 text-primary" /> Topics I’d like to discover
      </legend>
      <p className="mb-3 text-muted-foreground">
        Optional: up to {DISCOVER_MAX} CHI topics outside your interests. The ones you chose as interests are turned off here. “Surprise me” and “Something different” use them, and My plan suggests a few.
      </p>
      <p role="status" className="mb-3 inline-flex rounded-full bg-muted px-3 py-1 font-medium">
        {discover.length} of {DISCOVER_MAX} chosen
      </p>
      <TopicPicker topics={topics} selected={discover} onToggle={toggle} counts={counts} max={DISCOVER_MAX} locked={interests} lockedText="Your interest" collapsedCount={9} />
    </fieldset>
  );
}
