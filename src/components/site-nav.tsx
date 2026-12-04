"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarHeart, Compass, Handshake, Home, Landmark, Settings2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAdmin } from "@/lib/store";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/plan", label: "My plan", icon: CalendarHeart },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

const COMMUNITY = { href: "/community", label: "Community", icon: Users };
const OUTINGS = { href: "/outings", label: "Outings", icon: Landmark };
const CONNECT = { href: "/connect", label: "Connect", icon: Handshake };
// Pages that belong to Connect (so its tab is highlighted there)
const CONNECT_PATHS = ["/connect", "/qa", "/meetups", "/meet", "/leaderboard", "/chat"];

/** Community and Outings appear in the navigation only when an organiser has turned their features on. */
function useItems() {
  const f = useAdmin((s) => s.features);
  const community = !!f && (f.community || f.researchMatch || f.directory);
  const outings = !!f?.outings;
  // Connect is always there; the social features inside open when the organisers turn them on
  return [...ITEMS.slice(0, 3), ...(community ? [COMMUNITY] : []), CONNECT, ...(outings ? [OUTINGS] : []), ...ITEMS.slice(3)];
}
const COLS: Record<number, string> = { 4: "grid-cols-4", 5: "grid-cols-5", 6: "grid-cols-6", 7: "grid-cols-7", 8: "grid-cols-8" };

const active = (path: string, href: string) =>
  href === "/" ? path === "/" : href === "/connect" ? CONNECT_PATHS.some((x) => path === x || path.startsWith(x + "/")) : path.startsWith(href) || (href === "/settings" && (path === "/card" || path.startsWith("/card/")));

export function TopNav() {
  const path = usePathname();
  const items = useItems();
  return (
    <nav aria-label="Main" data-ui="topnav" className="hidden md:block">
      <ul className="flex gap-1">
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              data-ui="nav-link"
              title={items.length > 6 ? label : undefined}
              aria-current={active(path, href) ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-medium hover:bg-muted",
                active(path, href) && "bg-primary text-primary-foreground hover:bg-primary"
              )}
            >
              <Icon aria-hidden className="size-5" />
              <span className={cn(items.length > 6 && "max-lg:sr-only")}>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  const items = useItems();
  return (
    <nav aria-label="Main" data-ui="bottomnav" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className={cn("grid", COLS[items.length] ?? "grid-cols-5")}>
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              data-ui="tab-link"
              aria-current={active(path, href) ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 font-medium",
                items.length > 6 ? "text-[0.68rem] tracking-tight" : "text-xs",
                active(path, href) ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon aria-hidden className={cn("size-5", active(path, href) && "stroke-[2.5]")} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
