"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { stepsFor, useTour } from "@/lib/tour";
import { useAdmin, useApp, useAppStyle } from "@/lib/store";
import { GUIDES, GUIDE_STYLE, GuideAvatar, guideName, type GuideId } from "./tour-guides";
import { NO_FEATURES } from "@/lib/shared-settings";
import { cn } from "@/lib/utils";

type Box = { top: number; left: number; width: number; height: number; step: number };
const PAD = 8;
const reduced = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce");

/** Animated guided tour: the Compass bot flies to each feature, spotlights it and explains it. */
export function Tour() {
  const { active, index, go, stop } = useTour();
  const router = useRouter();
  const pathname = usePathname();
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ w: 1280, h: 800 });
  const [bubbleH, setBubbleH] = useState(180);
  const el = useRef<Element | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const features = useAdmin((s) => s.features);
  const style = useAppStyle();
  const homeLayout = useAdmin((s) => s.homeLayout);
  // A guide that no longer exists (e.g. the retired plain one) falls back to the default guide
  const chosen = useApp((s) => s.prefs.tourGuide);
  const guide: GuideId = GUIDES.some((x) => x.id === chosen) ? (chosen as GuideId) : "navigator";
  const g = GUIDE_STYLE[guide];
  const steps = useMemo(() => stepsFor({ ...NO_FEATURES, ...features }, style ?? "compass", homeLayout, guideName(guide)), [features, style, homeLayout, guide]);
  const step = steps[Math.min(index, steps.length - 1)];

  // Past the last step: the tour is over
  useEffect(() => {
    if (active && index >= steps.length) stop();
  }, [active, index, steps.length, stop]);

  // Navigate to the step's page, wait for its element, scroll to it, then measure
  useEffect(() => {
    if (!active) return;
    if (pathname !== step.path) {
      router.push(step.path);
      return;
    }
    let tries = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    const measure = () => {
      const r = el.current?.getBoundingClientRect();
      setVp({ w: window.innerWidth, h: window.innerHeight });
      setBox(r ? { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2, step: index } : null);
    };
    // Pages can still shift after they appear (data, fonts, images), keep re-measuring on layout changes
    const ro = new ResizeObserver(() => measure());
    const find = () => {
      const found = document.querySelector(`[data-tour="${step.target}"]`);
      if (found) {
        el.current = found;
        found.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
        ro.observe(found);
        ro.observe(document.body);
        for (const ms of reduced() ? [50, 600] : [450, 1000, 1800]) later(measure, ms);
      } else if (tries++ < 20) {
        later(find, 100);
      } else {
        el.current = null;
        go(index + 1); // feature not shown right now (for example hidden by organisers): move on
      }
    };
    find();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      timers.forEach(clearTimeout);
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [active, index, pathname, step, router, go]);

  useLayoutEffect(() => {
    if (bubble.current) setBubbleH(bubble.current.offsetHeight);
  }, [index, box]);

  useEffect(() => {
    if (active) nextBtn.current?.focus();
  }, [active, index]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") stop();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft" && index > 0) go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, index, go, stop]);

  if (!active || index >= steps.length) return null;
  // Wait until this step has found its feature on the page (missing features are skipped, never shown floating)
  if (!box || box.step !== index) return <div className="fixed inset-0 z-[60] bg-[#17223d]/60" aria-hidden />;

  // Bubble placement: below the target if it fits, otherwise above; centred if no target
  const bw = Math.min(380, vp.w - 32);
  let top: number;
  let left: number;
  let below = true;
  if (box) {
    const fitsBelow = box.top + box.height + 16 + bubbleH < vp.h - 8;
    const fitsAbove = box.top - 16 - bubbleH > 8;
    below = fitsBelow || !fitsAbove;
    top = fitsBelow ? box.top + box.height + 16 : fitsAbove ? box.top - 16 - bubbleH : Math.max(16, vp.h - bubbleH - 96);
    left = Math.min(Math.max(16, box.left + box.width / 2 - bw / 2), vp.w - bw - 16);
  } else {
    top = vp.h / 2 - bubbleH / 2;
    left = vp.w / 2 - bw / 2;
  }
  const last = index === steps.length - 1;
  const move = "transition-all duration-500 ease-out motion-reduce:transition-none";

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" className="fixed inset-0 z-[60]">
      {/* Dim layer with a spotlight hole around the target */}
      {box ? (
        <div
          aria-hidden
          className={cn("pointer-events-none fixed rounded-2xl ring-4", g.ring, move)}
          style={{ top: box.top, left: box.left, width: box.width, height: box.height, boxShadow: "0 0 0 9999px rgb(23 34 61 / 0.6)" }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-[#17223d]/60" />
      )}
      {/* Click-blocker so the page underneath can't be used mid-tour */}
      <div className="fixed inset-0" onClick={() => go(index + 1)} aria-hidden />

      {/* Speech bubble in the chosen guide's style, with the guide riding on its corner */}
      <div
        ref={bubble}
        data-guide={guide}
        className={cn("fixed border text-card-foreground shadow-2xl", g.glass ? "bg-card/85 backdrop-blur-xl backdrop-saturate-150" : "bg-card", g.bubble, move)}
        style={{ top, left, width: bw }}
      >
        {g.tail && (
          // Chat-bubble tail pointing at the feature
          <span
            aria-hidden
            className={cn("absolute size-5 rotate-45 border bg-card", below ? "-top-2.5 border-r-0 border-b-0" : "-bottom-2.5 border-t-0 border-l-0")}
            style={{ left: Math.min(Math.max(28, box.left + box.width / 2 - left - 10), bw - 40) }}
          />
        )}
        <GuideAvatar id={guide} className={cn("tour-bot absolute -left-5 z-10", below ? "-top-7" : "-bottom-7")} />
        {g.band ? (
          <div className="relative overflow-hidden rounded-t-[inherit] px-5 pt-5 pb-3 pl-14 text-white" style={{ background: g.band }}>
            {g.route && (
              <svg aria-hidden viewBox="0 0 200 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-6 w-full opacity-40">
                <path d="M0 30 C40 5 70 38 110 20 S170 8 200 22" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="5 5" />
              </svg>
            )}
            <p className="relative mb-1 text-xs font-bold tracking-wide uppercase opacity-90">
              Step {index + 1} of {steps.length}
            </p>
            <h2 id="tour-title" className="relative text-xl font-bold">
              {step.title}
            </h2>
          </div>
        ) : (
          <div className="px-5 pt-6 pl-13">
            {g.bar ? (
              <div className="mb-3 flex items-center gap-3" aria-hidden>
                <span className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {index + 1} / {steps.length}
                </span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary transition-all" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
                </span>
              </div>
            ) : (
              <p className="mb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                Step {index + 1} of {steps.length}
              </p>
            )}
            <h2 id="tour-title" className="text-xl font-bold">
              {g.bar && <span className="sr-only">Step {index + 1} of {steps.length}: </span>}
              {step.title}
            </h2>
          </div>
        )}
        <div className="px-5 pb-5">
        <p id="tour-text" aria-live="polite" className="mt-2">
          {step.text}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={stop} className="mr-auto inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-muted">
            <X aria-hidden className="size-4" /> Skip tour
          </button>
          {index > 0 && (
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous step" className="inline-flex size-11 items-center justify-center rounded-full border-2 hover:bg-muted">
              <ArrowLeft aria-hidden className="size-5" />
            </button>
          )}
          <button
            ref={nextBtn}
            type="button"
            onClick={() => go(index + 1)}
            aria-label={last ? "Finish tour" : "Next step"}
            title={last ? "Finish tour" : "Next step"}
            className="inline-flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            {last ? <Check aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
          </button>
        </div>
        {!g.bar && (
          <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
            {steps.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/30")} />
            ))}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
