import { cn } from "@/lib/utils";

/** White letters stay readable (at least 4.5:1) on every one of these. */
const COLORS = ["#2a71ac", "#b5521a", "#1f7a4d", "#6a4fa3", "#a63a6c", "#2e4ea2", "#8a5a00", "#0f6f78"];
const colorOf = (name: string) => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};

/** A person as the first letter of their first name, in a color that is always the same for that name. Decorative. */
export function LetterAvatar({ name, className }: { name: string; className?: string }) {
  const n = name.trim();
  return (
    <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-full font-bold text-white select-none", className)} style={{ background: colorOf(n || "?") }}>
      {(Array.from(n)[0] ?? "?").toUpperCase()}
    </span>
  );
}
