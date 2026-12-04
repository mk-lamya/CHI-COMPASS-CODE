"use client";
import { useEffect, useId, useState } from "react";
import { CheckCircle2, ChevronDown, Trophy, Zap, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDay } from "@/lib/format";

let loaders = 0; // how many loading indicators are on screen (normally 0 or 1)

export function Loading({ error }: { error?: string | null }) {
  // While loading, flag the page so the header compass spins too (see globals.css)
  useEffect(() => {
    if (error) return;
    const el = document.documentElement;
    loaders++;
    el.dataset.loading = "true";
    return () => {
      loaders = Math.max(0, loaders - 1);
      if (!loaders) delete el.dataset.loading;
    };
  }, [error]);
  if (error)
    return (
      <p role="alert" className="rounded-lg border border-destructive p-4">
        {error}. Check your connection and reload the page.
      </p>
    );
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-4 py-20 text-muted-foreground">
      {/* Compass spinner: the needle searches for north (still under reduced motion) */}
      <svg viewBox="0 0 48 48" aria-hidden className="size-16 text-primary" fill="none">
        <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="3" opacity="0.25" />
        <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="3" strokeDasharray="22 110" strokeLinecap="round" className="compass-orbit" />
        <g className="compass-search">
          <polygon points="24,9 28.5,24 19.5,24" fill="#d85274" />
          <polygon points="24,39 28.5,24 19.5,24" fill="currentColor" />
          <circle cx="24" cy="24" r="2.6" fill="var(--background)" stroke="currentColor" strokeWidth="1.5" />
        </g>
      </svg>
      <p className="font-medium">Loading the program…</p>
    </div>
  );
}

export function PageTitle({ title, intro, icon: Icon }: { title: string; intro?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <div data-ui="page-title" className="mb-8 flex items-center gap-4">
      {Icon && (
        <span data-ui="title-icon" className="hidden size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--hero-a)] to-[var(--hero-b)] text-[var(--hero-fg)] shadow-md" aria-hidden>
          <Icon className="size-7" />
        </span>
      )}
      <div>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
        {intro && <p className="mt-1 max-w-prose text-lg text-muted-foreground">{intro}</p>}
      </div>
    </div>
  );
}

/** Circular energy gauge: what is still there to enjoy; green once the day's energy is fully planned, or more. */
export function EnergyRing({ used, budget, size = 120 }: { used: number; budget: number; size?: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const done = used >= budget;
  const left = Math.max(0, budget - used), extra = Math.max(0, used - budget);
  const Icon = extra ? Trophy : done ? CheckCircle2 : Zap;
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={Math.max(budget, used)}
      aria-valuenow={used}
      aria-label={extra ? `Energy: goal of ${budget} passed, ${extra} more. Well done!` : done ? `Energy: goal of ${budget} reached. Well done!` : `Energy: ${left} of ${budget} still to enjoy`}
      className="relative shrink-0"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" className={done ? "stroke-[var(--ok)] opacity-25" : "stroke-muted"} />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, used / budget))} className={done ? "stroke-[var(--ok)]" : "stroke-primary"} style={{ transition: "stroke-dashoffset .6s ease, stroke .4s ease" }} />
      </svg>
      <div className={cn("absolute inset-0 flex flex-col items-center justify-center", done && "text-[var(--ok)]")} aria-hidden>
        <span className="text-2xl leading-none font-bold tabular-nums">{extra ? `+${extra}` : done ? budget : left}</span>
        <span className={cn("mt-1 inline-flex items-center gap-1 text-xs font-bold", !done && "font-medium text-muted-foreground")}>
          <Icon className="size-3.5" />
          {extra ? "bonus!" : done ? "all set!" : "to enjoy"}
        </span>
      </div>
    </div>
  );
}

export function Btn({ variant = "primary", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" }) {
  return (
    <button
      data-ui="btn"
      {...props}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-bold disabled:opacity-50",
        variant === "primary" && "bg-primary text-primary-foreground hover:ring-4 hover:ring-primary/25",
        variant === "outline" && "border-2 border-primary text-primary hover:bg-primary/10",
        variant === "ghost" && "hover:bg-muted",
        className
      )}
    />
  );
}

/** Accessible day picker: a group of toggle buttons. */
export function DayPicker({ days, value, onChange }: { days: string[]; value: string; onChange: (d: string) => void }) {
  return (
    <div role="group" aria-label="Choose a day" className="scroll-row -mx-4 mb-2 flex gap-2 overflow-x-auto px-4">
      {days.map((d) => (
        <button
          key={d}
          onClick={() => onChange(d)}
          aria-pressed={d === value}
          className={cn(
            "min-h-11 shrink-0 rounded-lg border px-4 font-medium",
            d === value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
          )}
        >
          {fmtDay(d)}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4 rounded-lg border p-3">
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-6 shrink-0 accent-[var(--primary)]"
      />
    </label>
  );
}

export function Segmented<T extends string | number>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: T; label: string; hint?: string; icon?: LucideIcon }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-bold">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]"
            )}
          >
            <input type="radio" name={legend} checked={value === o.value} onChange={() => onChange(o.value)} className={cn("mt-0.5 size-6 shrink-0 accent-[var(--primary)]", o.icon && "sr-only")} />
            {o.icon && <o.icon aria-hidden className="size-7 shrink-0 text-primary" />}
            <span>
              <span className="block font-medium">{o.label}</span>
              {o.hint && <span className="block text-sm text-muted-foreground">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A collapsible group (native details/summary, so keyboard and screen readers work without ARIA).
 * The summary shows the title and, when closed, a one-line recap of the current choices.
 * Keep section headings outside: some screen readers drop headings inside a summary.
 */
export function Disclosure({ title, recap, icon: Icon, defaultOpen = false, children }: { title: string; recap?: string; icon?: LucideIcon; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <details open={defaultOpen} data-ui="disclosure" className="group rounded-xl border bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
        {Icon && <Icon aria-hidden className="size-5 shrink-0 text-primary" />}
        <span className="flex-1">
          <span className="block font-bold">{title}</span>
          {recap && <span className="block text-sm text-muted-foreground group-open:hidden">{recap}</span>}
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t px-4 pt-4 pb-5">{children}</div>
    </details>
  );
}

export function TopicPicker({
  topics,
  selected,
  onToggle,
  counts,
  max,
  collapsedCount,
  locked,
  lockedText,
}: {
  topics: { id: string; label: string; emoji: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  counts?: Record<string, number>;
  max?: number;
  /** Show only this many topics (your picks first) until "Show all" is pressed. */
  collapsedCount?: number;
  /** Topics shown but turned off, and the words that say why. */
  locked?: string[];
  lockedText?: string;
}) {
  const [all, setAll] = useState(false);
  const listId = useId();
  const collapsible = collapsedCount != null && topics.length > collapsedCount;
  // Collapsed: everything you picked, then the first others you can still pick (locked ones last), keeping the original order
  const rest = topics.filter((t) => !selected.includes(t.id));
  const keep = new Set(collapsible && !all ? [...topics.filter((t) => selected.includes(t.id)), ...rest.filter((t) => !locked?.includes(t.id)), ...rest.filter((t) => locked?.includes(t.id))].slice(0, Math.max(collapsedCount, selected.length)).map((t) => t.id) : topics.map((t) => t.id));
  const shown = topics.filter((t) => keep.has(t.id));
  return (
    <div className="space-y-3">
    <ul id={listId} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((t) => {
        const on = selected.includes(t.id);
        const off = !!locked?.includes(t.id);
        const disabled = off || (!on && max != null && selected.length >= max);
        return (
          <li key={t.id}>
            <button
              onClick={() => onToggle(t.id)}
              aria-pressed={on}
              disabled={disabled}
              className={cn(
                "flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 py-2 text-left",
                on ? "border-primary bg-primary text-primary-foreground" : off ? "cursor-not-allowed border-dashed bg-muted text-muted-foreground" : disabled ? "opacity-50" : "hover:bg-muted"
              )}
            >
              <span className="flex-1 font-medium">{t.label}</span>
              {off && <span className="shrink-0 rounded-full border bg-card px-2 py-0.5 text-xs font-bold">{lockedText}</span>}
              {counts && !off && <span className={cn("text-sm", on ? "" : "text-muted-foreground")}>{counts[t.id] ?? 0} sessions</span>}
            </button>
          </li>
        );
      })}
    </ul>
      {collapsible && (
        <Btn variant="outline" className="rounded-full" aria-expanded={all} aria-controls={listId} onClick={() => setAll(!all)}>
          <ChevronDown aria-hidden className={cn("size-5 transition-transform", all && "rotate-180")} />
          {all ? "Show fewer topics" : `Show all ${topics.length} topics`}
        </Btn>
      )}
    </div>
  );
}
