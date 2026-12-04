"use client";
import Link from "next/link";
import { ArrowRight, CheckCircle2, IdCard } from "lucide-react";
import { useApp } from "@/lib/store";
import { cardMissing } from "./card-fields";
import { cn } from "@/lib/utils";

/** Settings: the attendee's profile (name, QR code, how they connect), with what is still missing to open Connect. */
export function ProfileBox() {
  const card = useApp((s) => s.card);
  const missing = cardMissing(card);
  const locked = missing.length > 0;
  const total = 3;
  const done = total - missing.length;
  return (
    <Link
      href="/card"
      data-tour="profile"
      className={cn("lift group flex flex-col gap-4 rounded-2xl border-2 bg-card p-5 shadow-sm sm:flex-row sm:items-center", locked ? "border-primary" : "border-border hover:border-primary")}
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#e17cab] text-2xl font-bold text-[#1b2847]" aria-hidden>
        {card.name.trim() ? card.name.trim()[0].toUpperCase() : <IdCard className="size-7" />}
      </span>
      <span className="flex-1">
        <span className="block text-xl font-bold">Profile</span>
        <span className="block text-muted-foreground">Who you are, your interests, your QR code and how you like to connect.</span>
        {locked ? (
          <span className="mt-2 block">
            <span className="block font-medium">Fill it in to unlock Connect. Still needed: {missing.join(", ")}.</span>
            <span className="mt-2 block h-2 w-full max-w-sm overflow-hidden rounded-full bg-muted" aria-hidden>
              <span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(done / 3) * 100}%` }} />
            </span>
            <span className="sr-only">{done} of 3 done</span>
          </span>
        ) : (
          <span className="mt-1 flex items-center gap-1 font-medium text-[var(--ok)]">
            <CheckCircle2 aria-hidden className="size-4" /> Complete
          </span>
        )}
      </span>
      <span className="inline-flex items-center gap-1 font-bold text-primary">
        {locked ? "Fill in" : "Open"} <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
