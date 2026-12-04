"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ListFilter } from "lucide-react";
import { KIND_LABEL, type Kind } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import { cn } from "@/lib/utils";

/** Drop-down to choose which session types to see. Nothing chosen = show all. */
export function KindFilter({ kinds, counts, value, onChange }: { kinds: Kind[]; counts: Partial<Record<Kind, number>>; value: Kind[]; onChange: (v: Kind[]) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const total = kinds.reduce((n, k) => n + (counts[k] ?? 0), 0);
  const text = !value.length ? "Show all" : value.length <= 2 ? value.map((k) => KIND_LABEL[k]).join(", ") : `${value.length} types`;
  const row = "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 hover:bg-muted has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]";
  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        btn.current?.focus();
      }}
    >
      <button ref={btn} type="button" aria-expanded={open} aria-controls="kind-filter" onClick={() => setOpen(!open)} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 bg-card px-4 font-bold hover:bg-muted">
        <ListFilter aria-hidden className="size-5 text-primary" />
        <span>
          <span className="sr-only">Session types: </span>
          {text}
        </span>
        <ChevronDown aria-hidden className={cn("size-5 transition-transform", open && "rotate-180")} />
      </button>
      <fieldset id="kind-filter" hidden={!open} className="pop-in absolute left-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border bg-card p-2 shadow-xl">
        <legend className="sr-only">Session types to show</legend>
        <label className={cn(row, "font-bold")}>
          <input type="checkbox" checked={!value.length} onChange={() => onChange([])} className="size-5 shrink-0 accent-[var(--primary)]" />
          <span className="flex-1">Show all</span>
          <span className="text-sm font-medium text-muted-foreground">{total}</span>
        </label>
        {kinds.map((k) => {
          const st = KIND_STYLE[k];
          return (
            <label key={k} className={row}>
              <input type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} className="size-5 shrink-0 accent-[var(--primary)]" />
              <st.icon aria-hidden className={cn("size-5 shrink-0", st.text)} />
              <span className="flex-1 font-medium">{KIND_LABEL[k]}</span>
              <span className="text-sm text-muted-foreground">{counts[k] ?? 0}</span>
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}
