"use client";
import { CheckCircle2, Trophy, Zap } from "lucide-react";
import { ENERGY_BUDGET, ENERGY_COST, ENERGY_ORDER, ENERGY_WHY, KIND_LABEL, type EnergyLevel } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import { cn } from "@/lib/utils";

/** "2" drawn as two bolts. Decorative: callers also write the number. */
export function Bolts({ n, className }: { n: number; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex", className)}>
      {Array.from({ length: n }, (_, i) => (
        <Zap key={i} className="size-4 fill-current" />
      ))}
    </span>
  );
}

/** What each session type costs, in that type's color, with the reason. Used in Get started and My plan. */
export function EnergyTable({ dense = false }: { dense?: boolean }) {
  return (
    <ul aria-label="Energy each session type uses" className={cn("grid gap-2", dense ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
      {ENERGY_ORDER.map((k) => {
        const st = KIND_STYLE[k];
        const n = ENERGY_COST[k];
        return (
          <li key={k} className="relative flex items-center gap-3 overflow-hidden rounded-xl border bg-card p-3 pl-4">
            <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", st.bar)} />
            <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", st.chip)}>
              <st.icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block leading-tight font-bold", st.text)}>{KIND_LABEL[k]}</span>
              <span className="block text-sm text-muted-foreground">{ENERGY_WHY[k]}</span>
            </span>
            <span className="flex shrink-0 flex-col items-center">
              <span className="text-2xl leading-none font-bold tabular-nums">{n}</span>
              {n > 0 && <Bolts n={n} className={st.text} />}
              <span className="sr-only">energy</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** "2 of 6 energy to enjoy", a cheer once the day is full, plus a short explanation (opens on demand). */
export function EnergyExplainer({ used, budget, level }: { used: number; budget: number; level: EnergyLevel }) {
  return (
    <div className="space-y-1 text-sm">
      <EnergyCheer used={used} budget={budget} />
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-bold text-primary underline">How does energy work?</summary>
        <div className="space-y-3 pb-1 text-left text-muted-foreground">
          <p>
            You have <strong className="text-foreground">{budget} energy a day</strong> ({level}: Low {ENERGY_BUDGET.low}, Medium {ENERGY_BUDGET.medium}, High {ENERGY_BUDGET.high}). Every session uses 1, 2 or 3, depending only on its type. That’s all there is to it.
          </p>
          <EnergyTable dense />
          <p>The numbers are our estimate of how tiring each type is. They are there to help you leave room for rest, not to limit you: you can always plan more.</p>
        </div>
      </details>
    </div>
  );
}

/** What is still there to enjoy; once the day's energy is planned, or passed, a congratulation. */
function EnergyCheer({ used, budget }: { used: number; budget: number }) {
  const extra = used - budget;
  if (extra < 0)
    return (
      <p role="status" className="font-medium">
        {used ? (
          <>
            <strong>{-extra}</strong> of {budget} energy still to enjoy
          </>
        ) : (
          <>
            All <strong>{budget}</strong> energy still to enjoy
          </>
        )}
      </p>
    );
  return (
    <p role="status" key={used} className="pop-in flex items-start gap-3 rounded-xl border-2 border-[var(--ok)] bg-[var(--ok)]/10 p-3 text-left">
      {extra ? <Trophy aria-hidden className="mt-0.5 size-6 shrink-0 text-[var(--ok)]" /> : <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0 text-[var(--ok)]" />}
      <span>
        <span className="block text-base font-bold">{extra ? "Congratulations, overachiever!" : "Well done, your day is complete!"}</span>
        {extra ? `You planned ${used} energy: your goal of ${budget}, and ${extra} more. Enjoy it, and treat yourself to a break.` : `You planned all ${budget} of your energy. Enjoy every bit of it!`}
      </span>
    </p>
  );
}
