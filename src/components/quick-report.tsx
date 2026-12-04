"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquareHeart, Siren, Star, X } from "lucide-react";
import { useAdmin } from "@/lib/store";

/**
 * Floating "Report or feedback" button, stacked above Ask Compass on every page.
 * Shown only when the organisers turn on Report a problem or Daily feedback.
 */
export function QuickReport() {
  const f = useAdmin((s) => s.features);
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  // Close on Escape or a click outside
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(false), btn.current?.focus());
    const click = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("click", click);
    };
  }, [open]);

  if (path.startsWith("/admin") || (!f?.reportIssue && !f?.feedback)) return null;
  const items = [
    f?.reportIssue && { href: "/report", icon: Siren, label: "Report a problem", hint: "A room is too full, too cold, no captions…" },
    f?.feedback && { href: "/feedback", icon: MessageSquareHeart, label: "Daily feedback", hint: "Tell the organizers how today went" },
    f?.feedback && { href: "/feedback#overall", icon: Star, label: "Overall feedback", hint: "Rate CHI as a whole and say what to change" },
  ].filter(Boolean) as { href: string; icon: typeof Siren; label: string; hint: string }[];

  return (
    <div ref={box} data-tour="quick-report" className="fixed right-4 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2 md:right-8 md:bottom-[5.5rem]">
      {open && (
        <ul id="quick-report-menu" aria-label="Report or feedback" className="w-72 space-y-1 rounded-2xl border bg-card p-2 shadow-xl">
          {items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} onClick={() => setOpen(false)} className="flex min-h-11 items-start gap-3 rounded-xl p-3 hover:bg-muted">
                <i.icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <span className="block font-bold">{i.label}</span>
                  <span className="block text-sm text-muted-foreground">{i.hint}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="quick-report-menu"
        aria-label="Report a problem or give feedback"
        className="group relative inline-flex size-12 items-center justify-center rounded-full border-2 border-primary bg-card text-primary shadow-lg ring-4 ring-background transition hover:scale-105"
      >
        {open ? <X aria-hidden className="size-6" /> : <Siren aria-hidden className="size-6" />}
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-full mr-3 -translate-y-1/2 rounded-lg bg-foreground px-2.5 py-1 text-sm font-bold whitespace-nowrap text-background opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Report or feedback</span>
      </button>
    </div>
  );
}
