"use client";
import { useId, useMemo, useRef, useState } from "react";
import { FileText, Sparkles, Tag } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { usePeople } from "@/lib/people";
import { useApp } from "@/lib/store";
import { LINE_MAX, suggestLine } from "@/lib/line-suggest";
import { cn } from "@/lib/utils";

const FROM = { paper: { icon: FileText, label: "Your paper" }, topic: { icon: Tag, label: "Topic" }, phrase: { icon: Sparkles, label: "CHI papers" } };

/** "Ask me about…": free text, with completions from the attendee's papers, the topics and phrases in CHI paper titles. */
export function LineField({ id }: { id: string }) {
  const card = useApp((s) => s.card);
  const setCard = useApp((s) => s.setCard);
  const { data: p } = useProgramme();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const { data: people } = usePeople(open && !!card.person);
  const hits = useMemo(() => {
    if (!p || !open) return [];
    const papers = people?.find((x) => x.id === card.person)?.c ?? [];
    return suggestLine(p, card.line, papers);
  }, [p, open, people, card.person, card.line]);
  const show = open && hits.length > 0;
  const pick = (line: string) => {
    setCard({ line });
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block font-bold">
        Ask me about…
      </label>
      <input
        ref={input}
        id={id}
        role="combobox"
        aria-expanded={show}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${list}-${active}` : undefined}
        aria-describedby={`${id}-hint`}
        maxLength={LINE_MAX}
        value={card.line}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => (setOpen(false), setActive(-1))}
        onChange={(e) => (setCard({ line: e.target.value }), setOpen(true), setActive(-1))}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!show) return void setOpen(true);
            e.preventDefault();
            setActive((a) => (e.key === "ArrowDown" ? (a + 1) % hits.length : (a <= 0 ? hits.length : a) - 1));
          } else if (e.key === "Enter" && show && active >= 0) {
            e.preventDefault();
            pick(hits[active].line);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className="min-h-11 w-full rounded-lg border-2 bg-background px-3"
        placeholder="e.g. haptic feedback for blind runners"
      />
      <ul id={list} role="listbox" aria-label="Suggestions" className={cn("absolute inset-x-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border bg-card p-1 shadow-xl", !show && "hidden")}>
        {hits.map((h, i) => {
          const Icon = FROM[h.from].icon;
          return (
            <li
              key={h.line}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(h.line)}
              onMouseEnter={() => setActive(i)}
              className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2", i === active && "bg-muted")}
            >
              <Icon aria-hidden className="size-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 font-medium">{h.text}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{FROM[h.from].label}</span>
            </li>
          );
        })}
      </ul>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
        {LINE_MAX - card.line.length} characters left. Write anything, or pick a suggestion.
      </p>
    </div>
  );
}
