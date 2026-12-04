"use client";
import Link from "next/link";
import { ArrowRight, Lock, Users } from "lucide-react";
import { useAdmin, useApp } from "@/lib/store";
import { useHydrated } from "@/components/providers";
import { Loading, PageTitle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { CONNECT_ITEMS } from "@/components/connect/items";
import { cardMissing } from "@/components/card-fields";
import { cn } from "@/lib/utils";

/**
 * Connect: the social features the organisers have opened, in an even grid.
 * They stay locked until the profile (Settings) has a name, an interest and how you like to connect.
 */
export default function ConnectPage() {
  const ready = useHydrated();
  const f = useAdmin((s) => s.features);
  const card = useApp((s) => s.card);
  if (!ready) return <Loading />;
  const missing = cardMissing(card);
  const locked = missing.length > 0;
  const items = CONNECT_ITEMS.filter((i) => f?.[i.feature]);
  return (
    <div className="page-in w-full">
      <PageTitle title="Connect" intro="Ways to meet people, ask questions and chat while you’re at CHI." icon={Users} />
      <PageBanner id="tab-connect" alt="Conference attendees meeting around a registration table" focus="upper" />

      {locked && (
        <Link href="/card" className="lift group mb-6 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-primary bg-card p-4">
          <Lock aria-hidden className="size-6 shrink-0 text-primary" />
          <span className="min-w-48 flex-1">
            <span className="block font-bold">Fill in your profile to unlock Connect</span>
            <span className="text-sm text-muted-foreground">Still needed: {missing.join(", ")}.</span>
          </span>
          <span className="inline-flex items-center gap-1 font-bold text-primary">
            Open profile <ArrowRight aria-hidden className="size-4" />
          </span>
        </Link>
      )}

      {items.length > 0 && (
        <>
          <h2 className="mb-3 text-xl font-bold">{locked ? "Opens when your profile is ready" : "Meet people at CHI"}</h2>
          <ul className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((i) => {
              const inner = (
                <>
                  <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl", locked ? "bg-muted" : "text-white")} style={locked ? undefined : { background: i.color }} aria-hidden>
                    <i.icon className="size-6" />
                  </span>
                  <span className="flex flex-1 flex-col">
                    <span className="block text-lg font-bold">{i.title}</span>
                    <span className={cn("block flex-1", !locked && "text-muted-foreground")}>{i.text}</span>
                    {locked ? (
                      <span className="mt-2 flex items-center gap-1 text-sm font-medium">
                        <Lock aria-hidden className="size-4" /> Locked until your profile is filled in
                      </span>
                    ) : (
                      <span className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-primary">
                        Open <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    )}
                  </span>
                </>
              );
              return (
                <li key={i.href} className="h-full">
                  {locked ? (
                    <div aria-disabled="true" className="flex h-full items-start gap-4 rounded-2xl border border-dashed bg-card p-5 text-muted-foreground">
                      {inner}
                    </div>
                  ) : (
                    <Link href={i.href} className="lift group flex h-full items-start gap-4 rounded-2xl border bg-card p-5 hover:border-primary">
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {!items.length && <p className="text-muted-foreground">More ways to connect open closer to the conference.</p>}
    </div>
  );
}
