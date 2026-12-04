"use client";
import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";

/** Who guides the "Show me around" tour. Each guide has its own character and speech-bubble style. */
export type GuideId = "classic" | "buddy" | "pin" | "spark" | "navigator";

/** Each guide has a name it introduces itself with ("Hi, I'm Bolt!"). Minimal speaks as the app itself. */
export const GUIDES: { id: GuideId; name: string; hint: string }[] = [
  { id: "classic", name: "Nova", hint: "The friendly yellow bot, in a soft card (original)" },
  { id: "buddy", name: "Bolt", hint: "A round robot that blinks, in a chat bubble that points at each feature" },
  { id: "pin", name: "Pina", hint: "A little map pin, in a travel-card bubble with a route line" },
  { id: "spark", name: "Stella", hint: "The CHI sparkle, in a frosted-glass bubble" },
  { id: "navigator", name: "Compass", hint: "A compass rose, in a card with a navy header" },
//   { id: "minimal", name: "Compass", hint: "No character: a calm, plain card with a progress bar" },
];
export const guideName = (id: GuideId | undefined) => GUIDES.find((g) => g.id === (id ?? "navigator"))?.name ?? "Compass";

/**
 * How each guide's bubble looks. Colours with white text keep at least 4.5:1:
 * navy #294270 (10:1), sky #1f5f94 (6.6:1).
 */
export const GUIDE_STYLE: Record<GuideId, { ring: string; bubble: string; band?: string; tail?: boolean; glass?: boolean; route?: boolean; bar?: boolean }> = {
  classic: { ring: "ring-[#f4b32b]", bubble: "rounded-3xl" },
  buddy: { ring: "ring-[#f16667]", bubble: "rounded-[1.75rem] border-t-4 border-t-[#f16667]", tail: true },
  pin: { ring: "ring-[#2a71ac]", bubble: "rounded-2xl", band: "#1f5f94", route: true },
  spark: { ring: "ring-[#f4b32b]", bubble: "rounded-3xl ring-2 ring-[#f4b32b]/60", glass: true },
  navigator: { ring: "ring-[#85b8ff]", bubble: "rounded-2xl", band: "#294270" },
//   minimal: { ring: "ring-[var(--primary)]", bubble: "rounded-xl", bar: true },
};

/** The guide's character (decorative). Animations stop with reduced motion. */
export function GuideAvatar({ id, className }: { id: GuideId; className?: string }) {
  const box = cn("flex size-14 items-center justify-center rounded-full shadow-lg ring-4 ring-card", className);
  switch (id) {
    case "classic":
      return (
        <span aria-hidden className={cn(box, "bg-[#f4b32b] text-[#1b2847]")}>
          <Bot className="size-8" />
        </span>
      );
    case "buddy":
      return (
        <span aria-hidden className={cn(box, "bg-[#fde3e3]")}>
          <svg viewBox="0 0 64 64" className="size-12">
            <line x1="32" y1="6" x2="32" y2="15" stroke="#1b2847" strokeWidth="3" strokeLinecap="round" />
            <circle cx="32" cy="6" r="4" fill="#f4b32b" className="guide-glow" />
            <rect x="10" y="15" width="44" height="38" rx="14" fill="#f16667" />
            <rect x="16" y="22" width="32" height="22" rx="9" fill="#fff" />
            <g className="guide-blink">
              <circle cx="25" cy="32" r="3.6" fill="#1b2847" />
              <circle cx="39" cy="32" r="3.6" fill="#1b2847" />
            </g>
            <path d="M26 38.5 Q32 43 38 38.5" fill="none" stroke="#1b2847" strokeWidth="2.6" strokeLinecap="round" />
            <rect x="5" y="28" width="6" height="12" rx="3" fill="#d85274" />
            <rect x="53" y="28" width="6" height="12" rx="3" fill="#d85274" />
          </svg>
        </span>
      );
    case "pin":
      return (
        <span aria-hidden className={cn(box, "bg-[#dcebf8]")}>
          <svg viewBox="0 0 64 64" className="size-12">
            <ellipse cx="32" cy="58" rx="11" ry="3" fill="#1b2847" opacity="0.18" />
            <path d="M32 4C19 4 11 13.5 11 25c0 15 21 33 21 33s21-18 21-33C53 13.5 45 4 32 4Z" fill="#2a71ac" />
            <circle cx="32" cy="25" r="13" fill="#fff" />
            <g className="guide-blink">
              <circle cx="27.5" cy="23.5" r="2.6" fill="#1b2847" />
              <circle cx="36.5" cy="23.5" r="2.6" fill="#1b2847" />
            </g>
            <path d="M27.5 29 Q32 32.5 36.5 29" fill="none" stroke="#1b2847" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </span>
      );
    case "spark":
      return (
        <span aria-hidden className={cn(box, "bg-[#294270]")}>
          <svg viewBox="0 0 64 64" className="size-12 guide-twinkle">
            <path d="M32 4 C34 22 42 30 60 32 C42 34 34 42 32 60 C30 42 22 34 4 32 C22 30 30 22 32 4Z" fill="#f4b32b" />
            <g className="guide-blink">
              <circle cx="27.5" cy="31" r="2.4" fill="#1b2847" />
              <circle cx="36.5" cy="31" r="2.4" fill="#1b2847" />
            </g>
            <path d="M28.5 36 Q32 38.6 35.5 36" fill="none" stroke="#1b2847" strokeWidth="2" strokeLinecap="round" />
            <circle cx="24" cy="35" r="2" fill="#e17cab" opacity="0.8" />
            <circle cx="40" cy="35" r="2" fill="#e17cab" opacity="0.8" />
            <path d="M51 9 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5Z" fill="#e17cab" />
          </svg>
        </span>
      );
    case "navigator":
      return (
        <span aria-hidden className={cn(box, "bg-[#294270]")}>
          <svg viewBox="0 0 64 64" className="size-12">
            <circle cx="32" cy="32" r="25" fill="none" stroke="#b6bade" strokeWidth="2" />
            <g stroke="#b6bade" strokeWidth="2" strokeLinecap="round">
              <line x1="32" y1="5" x2="32" y2="10" />
              <line x1="32" y1="54" x2="32" y2="59" />
              <line x1="5" y1="32" x2="10" y2="32" />
              <line x1="54" y1="32" x2="59" y2="32" />
            </g>
            <g className="guide-needle">
              <path d="M32 12 L38 32 L32 32 Z" fill="#ef7424" />
              <path d="M32 12 L26 32 L32 32 Z" fill="#f4b32b" />
              <path d="M32 52 L38 32 L32 32 Z" fill="#e8ebf7" />
              <path d="M32 52 L26 32 L32 32 Z" fill="#b6bade" />
            </g>
            <circle cx="32" cy="32" r="3.2" fill="#294270" stroke="#fff" strokeWidth="1.5" />
          </svg>
        </span>
      );
    // case "minimal":
      return null;
  }
}
