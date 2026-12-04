"use client";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { usePeople, type Presenter } from "@/lib/people";
import { exactPeople, normName, searchPeople } from "@/lib/people-search";
import { useApp } from "@/lib/store";
import { LetterAvatar } from "./avatar";
import { EmailVerify } from "./email-verify";
import { deviceKey } from "./connect/common";
import { cn } from "@/lib/utils";

const where = (x: Presenter) => [x.i, x.co].filter(Boolean).join(", ");

/** Full name, "I'm not in the program", and the proof that it's them for a program name. */
export function NameField({ id }: { id: string }) {
  const card = useApp((s) => s.card);
  const setCard = useApp((s) => s.setCard);
  // What is typed stays when the box is checked or unchecked
  const [text, setText] = useState(card.name);
  const toggle = (outside: boolean) => {
    // A confirmed email is kept until another name is really used, so checking the box by mistake loses nothing
    setCard({ outside: outside || undefined, name: outside ? "" : text.trim(), person: undefined });
  };
  return (
    <div className="space-y-3">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={!!card.outside} onChange={(e) => toggle(e.target.checked)} className="size-5 accent-[var(--primary)]" />
        I’m not in the program
      </label>
      {card.outside ? <OwnName id={id} text={text} setText={setText} /> : <ProgramName id={id} text={text} setText={setText} />}
      {!card.outside && card.person && <EmailVerify key={card.person} id={id} />}
    </div>
  );
}

/** For people who aren't in the program: their own name, which may not be a program name. */
type NameProps = { id: string; text: string; setText: (v: string) => void };
function OwnName({ id, text, setText }: NameProps) {
  const setCard = useApp((s) => s.setCard);
  const { data: people } = usePeople(true);
  const taken = !!people && exactPeople(people, text).length > 0;
  const [left, setLeft] = useState(false);
  // Saved only once the program's names are loaded, so an author's name can't slip through while they load
  const saved = useApp((s) => s.card.name);
  useEffect(() => {
    if (!people) return;
    const v = text.replace(/\s+/g, " ").trim();
    // With a confirmed name still held, half-typed text is not another name yet: wait for the field to be left
    if (useApp.getState().card.verified && !left) return;
    const name = v.length >= 3 && !exactPeople(people, v).length ? v : "";
    if (name === saved) return;
    if (name && useApp.getState().card.verified) {
      // Another name is used now: give the confirmed one back
      fetch("/api/identity", { method: "DELETE", headers: { "x-device-key": deviceKey() } }).catch(() => {});
      setCard({ name, verified: undefined });
    } else setCard({ name });
  }, [people, text, saved, left, setCard]);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-bold">
        Full name
      </label>
      <input id={id} maxLength={60} value={text} onChange={(e) => (setText(e.target.value), setLeft(false))} onBlur={() => setLeft(true)} autoComplete="name" aria-describedby={`${id}-hint`} className="min-h-11 w-full rounded-lg border-2 bg-background px-3" />
      <p id={`${id}-hint`} role="status" className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
        {taken ? (
          <>
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" /> <span>This name is in the program. If it’s you, uncheck the box and choose it; if not, add a middle name or initial.</span>
          </>
        ) : (
          "You’ll be shown as “Attendee”, without papers."
        )}
      </p>
    </div>
  );
}

/**
 * Full name: must be an author or keynote speaker of the CHI program. Suggestions appear while typing (close spellings
 * too); choosing one links the profile to that person, which is how chats can open it.
 */
function ProgramName({ id, text, setText }: NameProps) {
  const card = useApp((s) => s.card);
  const setCard = useApp((s) => s.setCard);
  const [focused, setFocused] = useState(false);
  const { data: people, error } = usePeople(focused || !!card.name);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useId();
  const box = useRef<HTMLDivElement>(null);
  const query = useDeferredValue(text);
  const found = useMemo(() => (people ? searchPeople(people, query) : []), [people, query]);
  const me = useMemo(() => people?.find((x) => x.id === card.person) ?? null, [people, card.person]);
  const picked = !!card.person && normName(text) === normName(card.name);
  const same = useMemo(() => (people && !picked ? exactPeople(people, query) : []), [people, query, picked]);

  const pick = (x: Presenter) => {
    setCard({ name: x.n, person: x.id, outside: undefined, ...(card.verified?.person === x.id ? {} : { verified: undefined }) });
    setText(x.n);
    setOpen(false);
    setActive(-1);
  };
  // A name already saved (before this rule, or synced) that is exactly one person's is linked to them
  useEffect(() => {
    if (!people || card.person || !card.name) return;
    const m = exactPeople(people, card.name);
    if (m.length === 1) setCard({ name: m[0].n, person: m[0].id });
  }, [people, card.person, card.name, setCard]);

  const onText = (v: string) => {
    setText(v);
    setOpen(true);
    setActive(-1);
    if (card.person || card.name) setCard({ name: "", person: undefined, verified: undefined }); // only a chosen person counts as a name
  };
  const leave = () => {
    setOpen(false);
    // Typed in full and only one person has that name: that's them
    if (!picked && people) {
      const m = exactPeople(people, text);
      if (m.length === 1) pick(m[0]);
    }
  };
  const show = open && focused && text.trim().length >= 2 && !picked;
  const none = show && !!people && query === text && !found.length;
  return (
    <div
      ref={box}
      className="relative"
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget)) {
          setFocused(false);
          leave();
        }
      }}
    >
      <label htmlFor={id} className="mb-1 block font-bold">
        Full name
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={show && found.length > 0}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 && show ? `${list}-${active}` : undefined}
        aria-describedby={`${id}-hint`}
        maxLength={60}
        value={text}
        autoComplete="off"
        spellCheck={false}
        placeholder="Start typing your name"
        onFocus={() => (setFocused(true), setOpen(true))}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!found.length) return;
            e.preventDefault();
            setOpen(true);
            setActive((a) => (e.key === "ArrowDown" ? (a + 1) % found.length : (a <= 0 ? found.length : a) - 1));
          } else if (e.key === "Enter" && show) {
            e.preventDefault();
            const x = found[active] ?? (same.length === 1 ? same[0] : found.length === 1 ? found[0] : null);
            if (x) pick(x);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className={cn("min-h-11 w-full rounded-lg border-2 bg-background px-3", picked && "border-[var(--ok)]")}
      />
      <ul id={list} role="listbox" aria-label="Names in the CHI program" className={cn("absolute inset-x-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border bg-card p-1 shadow-xl", !(show && found.length) && "hidden")}>
        {found.map((x, i) => (
          <li
            key={x.id}
            id={`${list}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(x)}
            onMouseEnter={() => setActive(i)}
            className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-2", i === active && "bg-muted")}
          >
            <LetterAvatar name={x.n} className="size-9" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{x.n}</span>
              <span className="line-clamp-1 text-sm text-muted-foreground">
                {where(x) || "Affiliation not listed"} · {x.c.length} in the program
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p id={`${id}-hint`} role="status" className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
        {picked ? (
          <>
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--ok)]" /> <span>{me ? where(me) || "In the CHI program" : "In the CHI program"}</span>
          </>
        ) : error ? (
          error
        ) : none ? (
          <>
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" /> <span>No one by that name in the CHI program. Write it as it appears on your paper, or check “I’m not in the program”.</span>
          </>
        ) : same.length > 1 ? (
          <span>{same.length} people have this name. Pick yours by its affiliation.</span>
        ) : text && !focused ? (
          <>
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" /> <span>Choose your name from the suggestions.</span>
          </>
        ) : focused && !people ? (
          "Loading names…"
        ) : (
          "As it appears in the CHI program (authors and keynote speakers)."
        )}
      </p>
    </div>
  );
}
