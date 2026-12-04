"use client";
import { useState } from "react";
import { KIND_LABEL, type Kind } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import type { Indexed } from "@/lib/programme";
import type { Session } from "@/lib/types";
import { SessionCard } from "./session-card";
import { Btn } from "./ui-bits";
import { cn } from "@/lib/utils";

/** One category of sessions, in its color: the first few (six unless said otherwise), then "Show all". */
export function KindGroup({ kind, rows, p, limit = 6, reason }: { kind: Kind; rows: Session[]; p: Indexed; limit?: number; reason?: (s: Session) => string }) {
  const [all, setAll] = useState(false);
  const st = KIND_STYLE[kind];
  return (
    <section aria-label={`${KIND_LABEL[kind]}: ${rows.length}`} className="relative overflow-hidden rounded-2xl border bg-card p-4 pl-5">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", st.bar)} />
      <h3 className={cn("mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1 font-bold", st.chip)}>
        <st.icon aria-hidden className="size-5" /> {KIND_LABEL[kind]} <span className="font-medium">· {rows.length}</span>
      </h3>
      <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {(all ? rows : rows.slice(0, limit)).map((s) => (
          <li key={s.id}>
            <SessionCard s={s} p={p} headingLevel={4} reason={reason?.(s)} />
          </li>
        ))}
      </ul>
      {rows.length > limit && (
        <Btn variant="outline" className="mt-4 rounded-full" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </Btn>
      )}
    </section>
  );
}
