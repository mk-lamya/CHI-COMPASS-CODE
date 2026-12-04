"use client";
import { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import { CHOOSABLE_KINDS, KIND_LABEL, traits, type Kind } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import { cn } from "@/lib/utils";

/** One-line summary of the choice, e.g. "All types" or "Paper talks, Workshops / course". */
export const kindsRecap = (kinds: Kind[] | undefined) => (kinds?.length ? kinds.map((k) => KIND_LABEL[k]).join(", ") : "All types");

/**
 * Which session types the attendee wants to attend: all of them, or only some (paper talks, keynotes, workshops…).
 * "Build my day", plan suggestions, surprises and stepping stones only use the chosen types.
 */
export function SessionTypePicker({ p, value, onChange }: { p: Indexed; value: Kind[] | undefined; onChange: (kinds: Kind[]) => void }) {
  const counts = useMemo(() => {
    const c: Partial<Record<Kind, number>> = {};
    p.sessions.forEach((s) => {
      const k = traits(s, p).kind;
      c[k] = (c[k] ?? 0) + 1;
    });
    return c;
  }, [p]);
  const some = !!value?.length;
  // The list of types folds away once chosen (it takes space); it opens when "Only some types" is picked
  const [open, setOpen] = useState(false);
  const listId = useId();
  const radio = "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border-2 p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]";
  const kinds = CHOOSABLE_KINDS.filter((k) => counts[k]);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 font-bold">Session types you want to attend</legend>
      <p className="text-sm text-muted-foreground">“Build my day” and the suggestions only use the types you choose. Breaks are always included.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={radio}>
          <input type="radio" name="kinds-mode" checked={!some} onChange={() => onChange([])} className="size-5 shrink-0 accent-[var(--primary)]" />
          <span>
            <span className="block font-medium">All types</span>
            <span className="block text-sm text-muted-foreground">Everything in the program</span>
          </span>
        </label>
        <label className={radio}>
          <input type="radio" name="kinds-mode" checked={some}
            onChange={() => {
              if (!some) {
                onChange([...kinds]);
                setOpen(true);
              }
            }}
            onClick={() => some && setOpen((o) => !o)} className="size-5 shrink-0 accent-[var(--primary)]" />
          <span>
            <span className="block font-medium">Only some types</span>
            <span className="block text-sm text-muted-foreground">Uncheck the ones you don’t want</span>
          </span>
        </label>
      </div>
      {some && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left hover:bg-muted"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">
              {value!.length} of {kinds.length} types chosen
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium text-primary">{open ? "Hide types" : "Show types"}</span>
          <ChevronDown aria-hidden className={cn("size-5 shrink-0 transition-transform", open && "rotate-180")} />
        </button>
      )}
      {some && open && (
        <fieldset id={listId} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="sr-only">Choose the session types</legend>
          {kinds.map((k) => {
            const Icon = KIND_STYLE[k].icon;
            const on = value!.includes(k);
            return (
              <label key={k} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border-2 p-3", on ? "border-primary bg-primary/5" : "border-dashed")}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => onChange(e.target.checked ? [...value!, k] : value!.filter((x) => x !== k))}
                  className="size-5 shrink-0 accent-[var(--primary)]"
                />
                <Icon aria-hidden className={cn("size-5 shrink-0", KIND_STYLE[k].text)} />
                <span className="flex-1 font-medium">{KIND_LABEL[k]}</span>
                <span className="text-sm text-muted-foreground">{counts[k]}</span>
              </label>
            );
          })}
        </fieldset>
      )}
    </fieldset>
  );
}
