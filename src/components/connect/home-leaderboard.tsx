"use client";
import { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, Medal, Trophy } from "lucide-react";
import { useAdmin, useApp } from "@/lib/store";
import type { LeaderBoard } from "@/lib/social";
import { api, useLive } from "./common";
import { LetterAvatar } from "@/components/avatar";
import { cn } from "@/lib/utils";

/**
 * Everyone is on the energy leaderboard. This keeps the name (from the profile) and energy level the board uses
 * up to date for this device; it runs wherever the board is shown.
 */
export function useLeaderboardProfile(on: boolean) {
  const name = useApp((s) => s.card.name);
  const energy = useApp((s) => s.needs.energy);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => api("/api/leaderboard", "POST", { action: "profile", name, energy }).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [on, name, energy]);
}

/** Home: the top of the energy leaderboard and where you stand, with a link to the full board. */
export function HomeLeaderboard() {
  const on = !!useAdmin((s) => s.features?.leaderboard);
  useLeaderboardProfile(on);
  const { data } = useLive<LeaderBoard>(on ? "/api/leaderboard?scope=all" : null, 30000);
  if (!on || !data) return null;
  const top = data.rows.slice(0, 5);
  const me = data.me;
  const meShown = top.some((r) => r.me);
  return (
    <section aria-labelledby="home-lb-h" className="rounded-2xl border bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="home-lb-h" className="flex items-center gap-2 text-xl font-bold">
          <Trophy aria-hidden className="size-6 text-primary" /> Energy leaderboard
        </h2>
        <Link href="/leaderboard" className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline-offset-4 hover:underline">
          Full board <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {top.length ? (
        <ol className="divide-y">
          {top.map((r) => (
            <li key={`${r.rank}-${r.name}`} className={cn("flex items-center gap-3 py-2", r.me && "rounded-lg bg-primary/10 px-2")}>
              <span className="flex w-8 justify-center font-bold tabular-nums">
                {r.rank <= 3 ? <Medal aria-hidden className={cn("size-5", r.rank === 1 ? "text-[#b8860b]" : r.rank === 2 ? "text-[#6b7280]" : "text-[#a0522d]")} /> : null}
                <span className={r.rank <= 3 ? "sr-only" : ""}>{r.rank}</span>
              </span>
              <LetterAvatar name={r.name} className="size-8 text-sm" />
              <span className="min-w-0 flex-1 truncate font-medium">
                {r.name}
                {r.me && <span className="ml-2 rounded bg-primary px-1.5 text-xs font-bold text-primary-foreground">You</span>}
              </span>
              <span className="font-bold tabular-nums">
                {r.points} <span className="text-sm font-normal text-muted-foreground">pts</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">No points yet. Check in to a session to get on the board.</p>
      )}
      {me && !meShown && (
        <p className="mt-2 border-t pt-2 text-sm">
          {me.rank ? (
            <>
              You’re <strong>#{me.rank}</strong> of {data.players} with <strong>{me.points}</strong> points.
            </>
          ) : (
            "You’re not on the board yet: check in to a session to start."
          )}
        </p>
      )}
      <p className="mt-2 text-sm text-muted-foreground">+5 for every session you attend, +5 bonus each day you stay within your energy, +1 to +3 for questions and meeting people.</p>
    </section>
  );
}
