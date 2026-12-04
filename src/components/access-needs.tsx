"use client";
import { Accessibility, Captions, Eye, Hand, HeartHandshake, Map as MapIcon, ShieldCheck, type LucideIcon } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { ACCESS_NEEDS, type AccessNeedId } from "@/lib/access";
import { cn } from "@/lib/utils";

const ICON: Record<AccessNeedId, LucideIcon> = { captions: Captions, deaf: Hand, mobility: Accessibility, lowvision: Eye, neuro: MapIcon };

/** Optional: what the attendee needs, and whether to tell the organizers (anonymously) so they can prepare for it. */
export function AccessNeeds() {
  const { data: p } = useProgramme();
  const access = useApp((s) => s.access);
  const setAccess = useApp((s) => s.setAccess);
  const toggle = (id: AccessNeedId) => {
    const needs = access.needs.includes(id) ? access.needs.filter((x) => x !== id) : [...access.needs, id];
    setAccess({ needs, ...(needs.length ? {} : { share: false }) });
  };
  return (
    <section aria-labelledby="access-h" data-tour="access-needs" className="space-y-4 rounded-2xl border-2 bg-card p-5">
      <div>
        <h2 id="access-h" className="flex items-center gap-2 text-xl font-bold">
          <Accessibility aria-hidden className="size-6 text-primary" /> Access needs <span className="text-base font-normal text-muted-foreground">(optional)</span>
        </h2>
        <p className="mt-1 text-muted-foreground">What would make CHI work better for you? Never shown on your profile or to other attendees.</p>
      </div>
      <fieldset>
        <legend className="sr-only">Choose what you need</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ACCESS_NEEDS.map((n) => {
            const Icon = ICON[n.id];
            const on = access.needs.includes(n.id);
            return (
              <label key={n.id} className={cn("flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 p-3", on && "border-primary bg-primary/5")}>
                <input type="checkbox" checked={on} onChange={() => toggle(n.id)} className="mt-1 size-5 shrink-0 accent-[var(--primary)]" />
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <span className="block font-medium">{n.label}</span>
                  <span className="block text-sm text-muted-foreground">{n.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {access.needs.length > 0 && (
        <div className="pop-in space-y-3 rounded-xl border-2 border-[#f4b32b] p-4">
          <p className="flex items-start gap-3">
            <HeartHandshake aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
            <span>
              <span className="block text-lg font-bold">Sharing helps the organizers support you better</span>
              <span>
                They can only prepare for needs they know about. If you share, they see how many people need captions, an interpreter, step-free seating or a quiet place, and in which sessions, so it can be ready <strong>before you arrive</strong>.
              </span>
            </span>
          </p>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-muted p-3">
            <input type="checkbox" checked={access.share} onChange={(e) => setAccess({ share: e.target.checked })} className="mt-1 size-5 shrink-0 accent-[var(--primary)]" />
            <span>
              <span className="block font-bold">Share anonymously with the organizers</span>
              <span className="block text-sm">My access needs and the sessions in my plan, without my name.</span>
            </span>
          </label>
          <p role="status" className="flex items-start gap-2 text-sm font-medium">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--ok)]" />
            {access.share ? (access.sent ? "Thank you. Your needs are counted, and kept up to date as your plan changes." : "Sharing…") : access.sent ? "Removing it from the server…" : "Not shared. Your choices stay on this device."}
          </p>
          <details>
            <summary className="min-h-11 cursor-pointer py-2 font-bold text-primary underline">What exactly is shared?</summary>
            <ul className="ml-5 list-disc space-y-1 pb-1 text-sm">
              <li>Organizers see totals only, such as “12 people need live captions in this session”. Counts of 1 to 4 appear as “fewer than 5”.</li>
              <li>It’s kept apart from your name, chats and points. Organizers can’t see who you are or contact you about it.</li>
              <li>Uncheck the box and it’s removed. It’s deleted a week after CHI in any case, and by Delete all my data.</li>
              <li>It’s a planning signal, not a booking. If you need something arranged for you personally, contact the conference’s accessibility team{p?.meta.a11yFaq ? <>: <a href={p.meta.a11yFaq} target="_blank" rel="noreferrer" className="font-medium text-primary underline">official accessibility information<span className="sr-only"> (opens in a new tab)</span></a></> : null}.</li>
            </ul>
          </details>
        </div>
      )}
    </section>
  );
}
