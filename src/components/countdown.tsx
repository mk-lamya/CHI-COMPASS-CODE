"use client";
import { useEffect, useState, type CSSProperties } from "react";
import type { Indexed } from "@/lib/programme";
import { useAdmin, type CountdownAnim } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Counts to the first session of the loaded programme (CHI 2026 now, CHI 2027 once its feed is loaded). */
function target(p: Indexed) {
  const first = p.sessions[0]?.st ?? p.meta.start ?? 0;
  const last = p.sessions[p.sessions.length - 1]?.en ?? p.meta.end ?? first;
  return { name: p.meta.name, start: first, end: last, place: p.meta.location.split(",").pop()?.trim() ?? "" };
}

const pad = (n: number) => String(n).padStart(2, "0");
const ACCENTS = ["#f4b32b", "#ef7424", "#e17cab", "#2a71ac"];

/** A number that animates when its value changes, in the style organisers picked. */
function Num({ v, anim, className }: { v: string; anim: CountdownAnim; className?: string }) {
  if (anim === "odometer")
    return (
      <span className={cn(className, "inline-flex overflow-hidden")}>
        {/* keyed by position + character, so only the digits that actually change roll */}
        {[...v].map((ch, i) => (
          <span key={`${i}-${ch}`} className="countdown-roll inline-block">
            {ch}
          </span>
        ))}
      </span>
    );
  const cls = { fade: "countdown-fade", blur: "countdown-blur", flip: "countdown-flip" }[anim as "fade" | "blur" | "flip"];
  return (
    <span key={cls ? v : "static"} className={cn(className, cls)}>
      {v}
    </span>
  );
}

/** variant "banner": top-right inside the hero · "strip": centred under the hero */
export function Countdown({ p, variant = "banner", anim: forced }: { p: Indexed; variant?: "banner" | "strip"; anim?: CountdownAnim }) {
  const chosen = useAdmin((s) => s.countdownAnim);
  const anim = forced ?? chosen ?? "fade";
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (now == null) return <div className="h-[88px] md:w-[320px]" aria-hidden />;

  const t = target(p);
  const date = new Intl.DateTimeFormat("en-US", { timeZone: p.meta.tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(t.start));

  if (now >= t.start && now < t.end)
    return (
      <p className="inline-flex self-start rounded-2xl bg-white/15 px-4 py-3 text-xl font-bold md:self-auto">
        {t.name} is happening now{t.place ? ` in ${t.place}` : ""}!
      </p>
    );

  // After the start the counter goes negative: it shows the time since the opening with a minus sign
  const past = now >= t.end;
  const left = Math.abs(t.start - now);
  const sign = past ? "−" : "";
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor(left / 3_600_000) % 24;
  const m = Math.floor(left / 60_000) % 60;
  const s = Math.floor(left / 1000) % 60;
  // value, label, progress through the next-larger unit (used by the "bar" style)
  const units: [string, string, number][] = [
    [sign + String(d), d === 1 ? "day" : "days", 1],
    [pad(h), "hours", h / 24],
    [pad(m), "min", m / 60],
    [pad(s), "sec", s / 60],
  ];

  const srText = past
    ? `${t.name} started ${d} days, ${h} hours and ${m} minutes ago, on ${date}.`
    : `${t.name} starts in ${d} days, ${h} hours and ${m} minutes, on ${date}.`;

  // Highlight style: tiles other than seconds glow briefly when their value changes
  const glow = (i: number, v: string, color: string) =>
    anim === "highlight" && i < 3 ? { key: v, className: "countdown-glow", style: { "--acc": color } as CSSProperties } : { key: "still" };

  if (variant === "strip") {
    return (
      <div className="flex flex-col items-center text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-sm font-bold tracking-wide text-primary uppercase">
          <span className="size-2 animate-pulse rounded-full bg-[#ef7424]" aria-hidden />
          {t.name} {past ? "started" : "starts in"}
        </span>
        <p className="mt-2 text-base text-muted-foreground">
          {date}
          {t.place ? ` · ${t.place}` : ""}
        </p>
        <div aria-hidden className="mt-5 flex items-start justify-center gap-1.5 sm:gap-3">
          {units.map(([v, l, frac], i) => {
            const g = glow(i, v, ACCENTS[i]);
            return (
              <div key={l} className="flex items-start gap-1.5 sm:gap-3">
                {i > 0 && <span className="hidden pt-3 text-2xl font-bold text-muted-foreground/60 min-[360px]:block sm:pt-4 sm:text-4xl">:</span>}
                <div
                  key={g.key}
                  style={g.style}
                  className={cn("flex min-w-[64px] flex-col items-center overflow-hidden rounded-2xl border bg-card px-2 shadow-sm sm:min-w-[112px] sm:px-4", g.className)}
                >
                  {anim === "bar" ? (
                    <span className="relative -mx-4 h-1.5 w-[calc(100%+2rem)]" style={{ background: `${ACCENTS[i]}40` }}>
                      <span
                        className="absolute inset-y-0 left-0"
                        style={{ width: `${Math.max(frac, 0.02) * 100}%`, background: ACCENTS[i], transition: frac === 0 ? "none" : "width .9s linear" }}
                      />
                    </span>
                  ) : (
                    <span className="-mx-4 h-1.5 w-[calc(100%+2rem)]" style={{ background: ACCENTS[i] }} />
                  )}
                  <Num v={v} anim={anim} className="py-2 text-[1.7rem] leading-none font-bold whitespace-nowrap text-primary tabular-nums sm:py-3 sm:text-5xl" />
                  <span className="pb-2 text-[0.65rem] font-bold tracking-widest text-muted-foreground uppercase sm:pb-3 sm:text-xs">{l}</span>
                </div>
              </div>
            );
          })}
        </div>
        <p className="sr-only">{srText}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:items-end">
      <p className="mb-2 text-sm font-medium opacity-90 md:text-right">
        {t.name} {past ? "started" : "starts in"} · {date}
        {t.place ? ` · ${t.place}` : ""}
      </p>
      {/* Visual ticking timer is hidden from screen readers; they get one calm sentence (updated each minute). */}
      <div aria-hidden className="flex flex-wrap gap-2">
        {units.map(([v, l, frac], i) => {
          const g = glow(i, v, "#ffffff");
          return (
            <div
              key={`${l}-${g.key}`}
              style={g.style}
              className={cn("relative flex min-w-[68px] flex-col items-center overflow-hidden rounded-2xl bg-white/15 px-3 py-2 backdrop-blur-sm", g.className)}
            >
              <Num v={v} anim={anim} className="text-2xl leading-none font-bold tabular-nums md:text-3xl" />
              <span className="mt-1 text-xs font-medium uppercase opacity-90">{l}</span>
              {anim === "bar" && (
                <span
                  className="absolute bottom-0 left-0 h-1 bg-white/70"
                  style={{ width: `${Math.max(frac, 0.02) * 100}%`, transition: frac === 0 ? "none" : "width .9s linear" }}
                />
              )}
            </div>
          );
        })}
      </div>
      <p className="sr-only">{srText}</p>
    </div>
  );
}
