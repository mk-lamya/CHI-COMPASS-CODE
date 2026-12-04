"use client";
import Link from "next/link";
import { Landmark, Users } from "lucide-react";
import { useAdmin } from "@/lib/store";

/** Footer links to optional features, shown only once the organisers turn them on. */
export function FeatureFooterLinks() {
  const f = useAdmin((s) => s.features);
  return (
    <>
      {f?.feedback && <Link className="underline" href="/feedback">Daily feedback</Link>}
      {f?.reportIssue && <Link className="underline" href="/report">Report a problem</Link>}
    </>
  );
}

/** Home cards for Community and City outings (feedback and reports use the floating button instead). */
export function FeaturePrompts() {
  const f = useAdmin((s) => s.features);
  const items = [
    (f?.community || f?.researchMatch || f?.directory) && { href: "/community", icon: Users, title: "Meet your community", text: "Find people who work on what you work on." },
    f?.outings && { href: "/outings", icon: Landmark, title: "Explore the city together", text: "Join other attendees visiting historic places." },
  ].filter(Boolean) as { href: string; icon: typeof Users; title: string; text: string }[];
  if (!items.length) return null;
  return (
    <ul aria-label="Conference features" data-tour="features" className="grid gap-3 sm:grid-cols-2">
      {items.map((i) => (
        <li key={i.href}>
          <Link href={i.href} className="flex min-h-11 items-start gap-3 rounded-2xl border bg-card p-4 hover:bg-muted">
            <i.icon aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
            <span>
              <span className="block font-bold">{i.title}</span>
              <span className="block text-sm text-muted-foreground">{i.text}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
