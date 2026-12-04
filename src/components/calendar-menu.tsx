"use client";
import { useEffect, useRef } from "react";
import { CalendarPlus, ExternalLink } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import type { Session } from "@/lib/types";
import { cn } from "@/lib/utils";

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20260413T083000Z

function details(s: Session, p: Indexed) {
  const room = s.r != null ? p.roomById.get(s.r)?.n ?? "" : "";
  const location = [room, p.meta.location].filter(Boolean).join(", ");
  const body = `${p.meta.name} session. Added from CHI Compass.`;
  return { title: s.n, location, body };
}

/**
 * Links to this app's calendar feed (/api/calendar) for some sessions. Calendar apps read the feed themselves:
 * nothing is downloaded. Google and Outlook need the app to be online (they cannot reach a computer's localhost).
 */
function feed(ids: number[], name: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const https = `${origin}/api/calendar?${new URLSearchParams({ ids: ids.join(","), name })}`;
  const webcal = https.replace(/^https?:/, "webcal:");
  return {
    google: `https://calendar.google.com/calendar/render?${new URLSearchParams({ cid: webcal })}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?${new URLSearchParams({ url: https, name })}`,
    apple: webcal,
    local: /^(localhost|127\.|\[::1\])/.test(typeof window === "undefined" ? "" : window.location.hostname),
  };
}

/** A small disclosure menu that closes on Escape or a click outside. */
function useClosingMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) {
        el.open = false;
        if (e instanceof KeyboardEvent) el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return ref;
}

const item = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-muted";
const panel = "absolute z-30 rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl";
const newTab = <span className="sr-only"> (opens in a new tab)</span>;

/** Add ONE session: Google and Outlook open with the event filled in; Apple Calendar opens to add it. No file. */
export function CalendarMenu({ s, p }: { s: Session; p: Indexed }) {
  const ref = useClosingMenu();
  const d = details(s, p);
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: d.title,
    dates: `${utc(s.st)}/${utc(s.en)}`,
    location: d.location,
    details: d.body,
  })}`;
  const outlook = `https://outlook.live.com/calendar/0/deeplink/compose?${new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: d.title,
    startdt: new Date(s.st).toISOString(),
    enddt: new Date(s.en).toISOString(),
    location: d.location,
    body: d.body,
  })}`;
  const close = () => ref.current?.removeAttribute("open");

  return (
    <details ref={ref} className="relative">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border px-3.5 text-sm font-bold hover:bg-muted [&::-webkit-details-marker]:hidden">
        <CalendarPlus aria-hidden className="size-4" />
        Calendar<span className="sr-only">: add “{s.n}” to your calendar</span>
      </summary>
      {/* Opens upwards: the button sits at the bottom of the card */}
      <div className={cn(panel, "right-0 bottom-12 w-64 sm:right-auto sm:left-0 sm:w-72")}>
        <p className="px-3 pt-1 pb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">Add to calendar</p>
        <a href={google} target="_blank" rel="noreferrer" className={item} onClick={close}>
          <ExternalLink aria-hidden className="size-4" /> Google Calendar{newTab}
        </a>
        <a href={outlook} target="_blank" rel="noreferrer" className={item} onClick={close}>
          <ExternalLink aria-hidden className="size-4" /> Outlook{newTab}
        </a>
        <a href={feed([s.id], s.n.slice(0, 60)).apple} className={item} onClick={close}>
          <ExternalLink aria-hidden className="size-4" /> Apple Calendar<span className="sr-only"> (opens your Calendar app)</span>
        </a>
      </div>
    </details>
  );
}

/**
 * Add a whole PLAN: each choice is a direct link that asks that calendar to add the plan's feed.
 * The calendar then shows all the sessions; nothing is downloaded.
 */
export function PlanCalendarMenu({ ids, p, className, onEmpty }: { ids: number[]; p: Indexed; className?: string; /** clicked while nothing is planned */ onEmpty?: () => void }) {
  const ref = useClosingMenu();
  if (!ids.length)
    return (
      <button type="button" data-ui="btn" onClick={onEmpty} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-5 font-bold hover:bg-muted", className)}>
        <CalendarPlus aria-hidden className="size-5" /> Add to calendar
      </button>
    );
  const f = feed(ids, `My ${p.meta.name} plan`);
  const close = () => ref.current?.removeAttribute("open");
  return (
    <details ref={ref} className="relative">
      <summary
        data-ui="btn"
        className={cn("inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border-2 border-primary px-5 font-bold text-primary hover:bg-primary/10 [&::-webkit-details-marker]:hidden", className)}
      >
        <CalendarPlus aria-hidden className="size-5" /> Add to calendar
        <span className="sr-only"> ({ids.length} sessions)</span>
      </summary>
      <div className={cn(panel, "top-13 left-0 w-72 max-w-[calc(100vw-2rem)]")}>
        <p className="px-3 pt-1 pb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">Add your {ids.length} sessions to</p>
        <a href={f.google} target="_blank" rel="noreferrer" className={item} onClick={close}>
          <ExternalLink aria-hidden className="size-4" /> Google Calendar{newTab}
        </a>
        <a href={f.outlook} target="_blank" rel="noreferrer" className={item} onClick={close}>
          <ExternalLink aria-hidden className="size-4" /> Outlook{newTab}
        </a>
        <a href={f.apple} className={item} onClick={close}>
          <ExternalLink aria-hidden className="size-4" /> Apple Calendar<span className="sr-only"> (opens your Calendar app)</span>
        </a>
        <p className="px-3 pt-2 pb-1 text-xs text-muted-foreground">
          {f.local
            ? "Google and Outlook can add your plan once the app is online; this preview runs on your computer."
            : "Your calendar shows the sessions in your plan now. Add it again after you change your plan."}
        </p>
      </div>
    </details>
  );
}
