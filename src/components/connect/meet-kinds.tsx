"use client";
import { Backpack, Briefcase, FlaskConical, GraduationCap, MessageCircle, type LucideIcon } from "lucide-react";
import type { MeetKind } from "@/lib/social";
import { cn } from "@/lib/utils";

/** Each kind of meeting has its own colour and icon, so a request's purpose is clear at a glance. */
export const MEET_UI: Record<MeetKind, { icon: LucideIcon; bar: string; badge: string; soft: string }> = {
  internship: { icon: Backpack, bar: "bg-[#ef7424]", badge: "bg-[#ef7424] text-[#1b2847]", soft: "bg-[#ef7424]/10" },
  job: { icon: Briefcase, bar: "bg-[#b5466b]", badge: "bg-[#b5466b] text-white", soft: "bg-[#b5466b]/10" },
  collaboration: { icon: FlaskConical, bar: "bg-[#2a71ac]", badge: "bg-[#2a71ac] text-white", soft: "bg-[#2a71ac]/10" },
  mentoring: { icon: GraduationCap, bar: "bg-[#1f7a4d]", badge: "bg-[#1f7a4d] text-white", soft: "bg-[#1f7a4d]/10" },
  other: { icon: MessageCircle, bar: "bg-[#6a4fa3]", badge: "bg-[#6a4fa3] text-white", soft: "bg-[#6a4fa3]/10" },
};

/** "Wants: Internship" style badge. */
export function KindBadge({ kind, label, prefix, className }: { kind: MeetKind; label: string; prefix?: string; className?: string }) {
  const ui = MEET_UI[kind];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold", ui.badge, className)}>
      <ui.icon aria-hidden className="size-4" />
      {prefix && <span className="font-medium">{prefix}</span>}
      {label}
    </span>
  );
}
