"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useProgramme } from "@/lib/programme";
import type { Card } from "@/lib/store";
import { decodeCard } from "@/lib/card";
import { useHydrated } from "@/components/providers";
import { ProfileView } from "@/components/profile-view";
import { Loading } from "@/components/ui-bits";

export default function ViewCard() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const [card, setCard] = useState<Card | null | undefined>(undefined);

  useEffect(() => {
    const read = () => setCard(decodeCard(window.location.hash.slice(1)));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (!p || !ready || card === undefined) return <Loading error={error} />;
  if (card === null)
    return (
      <div role="alert" className="space-y-3">
        <h1 className="text-2xl font-bold">This profile link isn&apos;t valid</h1>
        <p>It may have been cut off when copying. Ask the person to show their QR code again.</p>
        <Link href="/card" className="font-bold text-primary underline">
          Back to my profile
        </Link>
      </div>
    );

  return <ProfileView card={card} p={p} label="Profile" />;
}
