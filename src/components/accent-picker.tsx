"use client";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Moon, Paintbrush, Palette, RotateCcw, Sun, TriangleAlert } from "lucide-react";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

export const DEFAULT_ACCENT = "#85b8ff";
export const DEFAULT_SURFACE = "#fbfaf7";

const ACCENT_SWATCHES = [
  { hex: "#85b8ff", name: "Sky blue" },
  { hex: "#ffdf8f", name: "Soft yellow" },
  { hex: "#fff1cd", name: "Cream yellow" },
  { hex: "#fff8e6", name: "Pale cream" },
  { hex: "#ffd966", name: "Light yellow" },
  { hex: "#f4b32b", name: "Banner gold" },
  { hex: "#ffc857", name: "Sunflower" },
  { hex: "#ffe5b4", name: "Peach" },
  { hex: "#f6d365", name: "Honey" },
];
const SURFACE_SWATCHES = [
  { hex: "#fbfaf7", name: "Paper" },
  { hex: "#ffffff", name: "White" },
  { hex: "#fcf5e9", name: "Warm cream" },
  { hex: "#f5deb3", name: "Wheat" },
  { hex: "#fdf3e1", name: "Light wheat" },
  { hex: "#eef0f8", name: "Lavender mist" },
  { hex: "#eef7f1", name: "Mint" },
  { hex: "#fdeee4", name: "Peach" },
  { hex: "#f3efe6", name: "Linen" },
];

// Fixed colours the picked colour must work with
const NAVY_BG = "#17223d"; // dark page (accent used as text)
const INK = "#1b2847"; // text colour
const MUTED = "#4a5578"; // secondary text in light mode
const ROYAL = "#2e4ea2"; // light-mode blue for text and links
const BUTTON = "#2e4ea2"; // light-mode button blue (banner royal)

function lum(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);

const subscribe = (cb: () => void) => {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => o.disconnect();
};
const useIsDark = () => useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"), () => false);

type Check = { label: string; value: number };

/** Generic colour picker: swatches, native picker, hex field, reset, live preview and WCAG contrast check. */
function ColorPicker(props: {
  id: string;
  title: string;
  icon: ReactNode;
  value: string;
  defaultValue: string;
  swatches: { hex: string; name: string }[];
  onChange: (hex: string) => void;
  previewMode: "dark" | "light";
  preview: (hex: string) => ReactNode;
  checks: (hex: string) => Check[];
}) {
  const { setPrefs } = useApp();
  const value = props.value.toLowerCase();
  const [draft, setDraft] = useState(value);
  const isDark = useIsDark();
  const apply = (hex: string) => {
    setDraft(hex);
    if (isHex(hex)) props.onChange(hex.toLowerCase());
  };
  const results = props.checks(value);
  const ok = results.every((c) => c.value >= 4.5);
  const needsSwitch = props.previewMode === "dark" ? !isDark : isDark;

  return (
    <section aria-labelledby={`${props.id}-h`} className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${props.id}-h`} className="inline-flex items-center gap-2 text-2xl font-bold">
          {props.icon} {props.title}
        </h2>
        {needsSwitch && (
          <button
            type="button"
            onClick={() => setPrefs({ theme: props.previewMode })}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-4 font-bold text-primary"
          >
            {props.previewMode === "dark" ? <Moon aria-hidden className="size-5" /> : <Sun aria-hidden className="size-5" />}
            Preview in {props.previewMode} mode
          </button>
        )}
      </div>

      <fieldset>
        <legend className="sr-only">Choose a color for {props.title}</legend>
        <div className="flex flex-wrap gap-3">
          {props.swatches.map((s) => {
            const on = value === s.hex;
            return (
              <label key={s.hex} className="group flex w-16 cursor-pointer flex-col items-center gap-1.5 text-center text-xs">
                <input type="radio" name={props.id} className="peer sr-only" checked={on} onChange={() => apply(s.hex)} />
                <span
                  className={cn(
                    "flex size-14 items-center justify-center rounded-full border-4 shadow-sm ring-1 ring-black/10 transition-transform group-hover:scale-105 peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]",
                    on ? "border-foreground" : "border-transparent"
                  )}
                  style={{ background: s.hex }}
                  aria-hidden
                >
                  {on && <Check className="size-6 text-[#1b2847]" />}
                </span>
                <span className={cn("font-medium", on ? "text-foreground" : "text-muted-foreground")}>{s.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`${props.id}-color`} className="mb-1 block text-sm font-medium">
            Pick any color
          </label>
          <input
            id={`${props.id}-color`}
            type="color"
            value={value}
            onChange={(e) => apply(e.target.value)}
            className="h-11 w-20 cursor-pointer rounded-lg border-2 bg-background p-1"
          />
        </div>
        <div>
          <label htmlFor={`${props.id}-hex`} className="mb-1 block text-sm font-medium">
            Hex code
          </label>
          <input
            id={`${props.id}-hex`}
            value={draft}
            onChange={(e) => apply(e.target.value.trim())}
            maxLength={7}
            spellCheck={false}
            aria-invalid={!isHex(draft)}
            className="min-h-11 w-32 rounded-lg border-2 bg-background px-3 font-mono uppercase"
          />
        </div>
        <button type="button" onClick={() => apply(props.defaultValue)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium hover:bg-muted">
          <RotateCcw aria-hidden className="size-4" /> Reset
        </button>
      </div>

      {props.preview(value)}
      <p role="status" className={cn("inline-flex flex-wrap items-center gap-2 text-sm font-medium", ok ? "text-[var(--ok)]" : "text-[var(--warn)]")}>
        {ok ? <Check aria-hidden className="size-4" /> : <TriangleAlert aria-hidden className="size-4" />}
        Contrast: {results.map((c) => `${c.value.toFixed(1)}:1 ${c.label}`).join(", ")}. {ok ? "Passes WCAG AA." : "Below WCAG AA (4.5:1)."}
      </p>
    </section>
  );
}

export function AccentPicker() {
  const { prefs, setPrefs } = useApp();
  return (
    <ColorPicker
      id="accent"
      title="Dark mode accent"
      icon={<Palette aria-hidden className="size-6 text-primary" />}
      value={prefs.accent ?? DEFAULT_ACCENT}
      defaultValue={DEFAULT_ACCENT}
      swatches={ACCENT_SWATCHES}
      onChange={(accent) => setPrefs({ accent })}
      previewMode="dark"
      checks={(hex) => [
        { label: "as text", value: ratio(hex, NAVY_BG) },
        { label: "on buttons", value: ratio(hex, INK) },
      ]}
      preview={(hex) => (
        <div className="flex flex-wrap items-center gap-3 rounded-xl p-4" style={{ background: NAVY_BG }}>
          <span className="rounded-full px-4 py-2 font-bold" style={{ background: hex, color: INK }}>
            Button
          </span>
          <span className="font-bold" style={{ color: hex }}>
            10:30–12:00 · highlighted text
          </span>
        </div>
      )}
    />
  );
}

export function SurfacePicker() {
  const { prefs, setPrefs } = useApp();
  return (
    <ColorPicker
      id="surface"
      title="Light mode background"
      icon={<Paintbrush aria-hidden className="size-6 text-primary" />}
      value={prefs.surface ?? DEFAULT_SURFACE}
      defaultValue={DEFAULT_SURFACE}
      swatches={SURFACE_SWATCHES}
      onChange={(surface) => setPrefs({ surface })}
      previewMode="light"
      checks={(hex) => [
        { label: "text", value: ratio(hex, INK) },
        { label: "secondary text", value: ratio(hex, MUTED) },
        { label: "links & buttons", value: ratio(hex, ROYAL) },
      ]}
      preview={(hex) => (
        <div className="space-y-2 rounded-xl border p-4" style={{ background: hex, borderColor: "#dde1ee" }}>
          <p className="font-bold" style={{ color: INK }}>
            Opening Plenary &amp; Keynote
          </p>
          <p className="text-sm" style={{ color: MUTED }}>
            Monday 13 April · Auditorium
          </p>
          <span className="inline-flex rounded-full px-4 py-2 font-bold" style={{ background: BUTTON, color: "#ffffff" }}>
            Build my day
          </span>
        </div>
      )}
    />
  );
}
