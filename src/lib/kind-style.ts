import { CircleDot, Coffee, Mic, Presentation, Shapes, Users, Wrench, type LucideIcon } from "lucide-react";
import type { Kind } from "./energy";

/**
 * Visual identity per session kind, using the CHI 2027 banner palette.
 * Always paired with an icon and an accessible label, never colour alone.
 */
export const KIND_STYLE: Record<Kind, { icon: LucideIcon; bar: string; chip: string; text: string }> = {
  talks: { icon: Presentation, bar: "bg-[#2a71ac]", chip: "bg-[#2a71ac]/15 text-[#1d5689] dark:text-[#8fc3ec]", text: "text-[#1d5689] dark:text-[#8fc3ec]" },
  keynote: { icon: Mic, bar: "bg-[#2e4ea2]", chip: "bg-[#2e4ea2]/15 text-[#2e4ea2] dark:text-[#aab9f0]", text: "text-[#2e4ea2] dark:text-[#aab9f0]" },
  workshop: { icon: Wrench, bar: "bg-[#f4b32b] dark:bg-[#85b8ff]", chip: "bg-[#f4b32b]/25 text-[#7a5200] dark:bg-[#85b8ff]/20 dark:text-[#85b8ff]", text: "text-[#7a5200] dark:text-[#f6c86a]" },
  posters: { icon: Shapes, bar: "bg-[#ef7424]", chip: "bg-[#ef7424]/15 text-[#a84a0d] dark:text-[#ffa66b]", text: "text-[#a84a0d] dark:text-[#ffa66b]" },
  social: { icon: Users, bar: "bg-[#e17cab]", chip: "bg-[#e17cab]/20 text-[#a63a6c] dark:text-[#f2a9cb]", text: "text-[#a63a6c] dark:text-[#f2a9cb]" },
  break: { icon: Coffee, bar: "bg-[#b6bade]", chip: "bg-[#b6bade]/30 text-[#4a5578] dark:text-[#c9cde3]", text: "text-[#4a5578] dark:text-[#c9cde3]" },
  other: { icon: CircleDot, bar: "bg-[#d85274]", chip: "bg-[#d85274]/15 text-[#a8334f] dark:text-[#f29ab0]", text: "text-[#a8334f] dark:text-[#f29ab0]" },
};
