"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Btn } from "@/components/ui-bits";

/** "Remove all (n)" for a list of removable items: asks first, then runs. Hidden when there is nothing to remove. */
export function ClearAll({ count, what, note, onConfirm }: { count: number; what: string; note?: string; onConfirm: () => void }) {
  const [ask, setAsk] = useState(false);
  if (!count) return null;
  if (!ask)
    return (
      <Btn variant="outline" onClick={() => setAsk(true)} className="border-[var(--warn)] bg-card text-[var(--warn)]">
        <Trash2 aria-hidden className="size-5" /> Remove all<span className="sr-only"> {what}</span> ({count})
      </Btn>
    );
  return (
    <div role="group" aria-label={`Remove all ${what}?`} className="pop-in w-full space-y-3 rounded-2xl border-2 border-[var(--warn)] bg-card p-4">
      <p className="font-bold">
        Remove all {count} {what}? This can’t be undone.
      </p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <div className="flex flex-wrap gap-2">
        <Btn
          onClick={() => {
            setAsk(false);
            onConfirm();
          }}
          className="bg-[var(--warn)] text-white dark:text-[#1b2847]"
        >
          <Trash2 aria-hidden className="size-5" /> Yes, remove all
        </Btn>
        <Btn variant="outline" onClick={() => setAsk(false)}>
          Cancel
        </Btn>
      </div>
    </div>
  );
}
