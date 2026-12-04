"use client";
import { BookmarkCheck, BookmarkPlus, ExternalLink } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import type { Presenter } from "@/lib/people";
import { useApp } from "@/lib/store";
import { fmtDay, fmtTime } from "@/lib/format";

/** What a person presents at CHI: papers, sessions, "Add to my plan". From the public program. */
export function PersonWork({ person, p }: { person: Presenter; p: Indexed }) {
  const { saved, toggleSaved, prefs } = useApp();
  return (
      <ul className="space-y-3">
        {person.c.map((cid) => {
          const c = p.contentById.get(cid);
          if (!c) return null;
          const s = c.s.map((x) => p.sessionById.get(x)).find(Boolean);
          const isSaved = !!s && saved.includes(s.id);
          const authors = c.a.map((a) => a.split("|")[0]);
          return (
            <li key={cid} className="space-y-2 rounded-2xl border bg-card p-4">
              <h3 className="text-lg font-bold">{c.t}</h3>
              <p className="text-sm text-muted-foreground">
                {authors.slice(0, 6).join(", ")}
                {authors.length > 6 && ` and ${authors.length - 6} more`}
                {authors[0] === person.n && " · first author"}
              </p>
              {s && (
                <p className="text-sm">
                  {fmtDay(p.dayOf(s.st))}, {fmtTime(s.st, p.meta.tz, prefs.clock24)} · {s.r != null ? p.roomById.get(s.r)?.n : ""} · {s.n}
                </p>
              )}
              {c.sum && <p className="text-sm">{c.sum}</p>}
              <div className="flex flex-wrap gap-2">
                {c.doi && (
                  <a href={c.doi} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground">
                    <ExternalLink aria-hidden className="size-4" /> Open paper<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
                {s && (
                  <button type="button" onClick={() => toggleSaved(s.id)} aria-pressed={isSaved} className="inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-bold hover:bg-muted">
                    {isSaved ? <BookmarkCheck aria-hidden className="size-4" /> : <BookmarkPlus aria-hidden className="size-4" />}
                    {isSaved ? "In my plan" : "Add to my plan"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
  );
}
