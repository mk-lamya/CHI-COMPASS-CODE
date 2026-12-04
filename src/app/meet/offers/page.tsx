"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, Handshake, Inbox, Pencil } from "lucide-react";
import { MEET_KINDS, type MeetState } from "@/lib/social";
import { Loading } from "@/components/ui-bits";
import { FeaturePage, Status, useLive } from "@/components/connect/common";
import { KindBadge, MEET_UI } from "@/components/connect/meet-kinds";
import { cn } from "@/lib/utils";

/**
 * My offers: what this attendee has published as "open to" (each kind of meeting as a card), how others see their
 * profile, and how many requests are waiting. Shown right after "List me as open to meetings", with a confirmation.
 */
export default function OffersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <FeaturePage feature="meetings" title="My offers" intro="What you’re open to, as other attendees see it." icon={Handshake}>
        <Offers />
      </FeaturePage>
    </Suspense>
  );
}

function Offers() {
  const sp = useSearchParams();
  const { data, error } = useLive<MeetState>("/api/meet", 20000);
  if (!data) return <Status error={error} text={error ? "" : "Loading…"} />;
  const pr = data.profile;
  if (!pr)
    return (
      <p className="rounded-2xl border bg-card p-5">
        You’re not listed yet.{" "}
        <Link href="/meet?tab=me" className="font-bold text-primary underline">
          Be open to meetings
        </Link>
      </p>
    );
  const waiting = data.inbox.filter((r) => r.status === "pending").length;
  const published = sp.get("published") === "1";
  return (
    <div className="space-y-6">
      {(published || sp.get("saved") === "1") && (
        <div role="status" className="pop-in flex items-start gap-4 rounded-2xl border-2 border-[var(--ok)] bg-card p-5">
          <CheckCircle2 aria-hidden className="check-draw size-10 shrink-0 text-[var(--ok)]" />
          <p>
            <span className="block text-xl font-bold">{published ? "Your offers are published" : "Your offers are updated"}</span>
            <span className="text-muted-foreground">
              Other attendees can now find you under “People open to meet” and send you a request. How to reach you stays private until you accept.
            </span>
          </p>
        </div>
      )}

      <section aria-labelledby="offers-h" className="space-y-3">
        <h2 id="offers-h" className="text-xl font-bold">
          You’re open to
        </h2>
        <ul className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {MEET_KINDS.filter((k) => pr.open.includes(k.id)).map((k) => {
            const ui = MEET_UI[k.id];
            return (
              <li key={k.id} className={cn("flex h-full items-start gap-3 rounded-2xl border bg-card p-4", ui.soft)}>
                <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl text-white", ui.bar)}>
                  <ui.icon className="size-6" />
                </span>
                <span>
                  <span className="block font-bold">{k.label}</span>
                  <span className="block text-sm text-muted-foreground">{k.hint}</span>
                  <span className="mt-1 block text-sm font-medium">
                    {data.inbox.filter((r) => r.kind === k.id).length} requests so far
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="preview-h" className="space-y-3">
        <h2 id="preview-h" className="flex items-center gap-2 text-xl font-bold">
          <Eye aria-hidden className="size-5 text-primary" /> How others see you
        </h2>
        <div className="max-w-xl space-y-2 rounded-2xl border bg-card p-5">
          <p className="text-lg font-bold">{pr.name}</p>
          {pr.line && <p className="text-muted-foreground">{pr.line}</p>}
          <p className="flex flex-wrap gap-2">
            {pr.open.map((k) => (
              <KindBadge key={k} kind={k} label={MEET_KINDS.find((x) => x.id === k)?.label ?? k} />
            ))}
          </p>
          {pr.topics.length > 0 && <p className="text-sm text-muted-foreground">Topics: {pr.topics.join(", ")}</p>}
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/meet?tab=inbox" className="lift inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground">
          <Inbox aria-hidden className="size-5" /> Requests for you{waiting ? ` (${waiting} new)` : ""}
        </Link>
        <Link href="/meet?tab=me" className="lift inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-5 font-bold text-primary">
          <Pencil aria-hidden className="size-5" /> Edit my offers
        </Link>
        <Link href="/meet" className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-bold text-primary hover:bg-primary/5">
          People open to meet
        </Link>
      </div>
    </div>
  );
}
