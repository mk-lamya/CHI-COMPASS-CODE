"use client";
import { Landmark } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useAdmin } from "@/lib/store";
import { useHydrated } from "@/components/providers";
import { Loading, PageTitle } from "@/components/ui-bits";
import { CityOutings } from "@/components/community/outings";
import { cityOf } from "@/lib/outings";

/** City outings: visit the host city's historic places together. Open only when the organisers turn it on. */
export default function OutingsPage() {
  const ready = useHydrated();
  const on = useAdmin((s) => s.features?.outings);
  const { data: p, error } = useProgramme();
  if (!ready || (!p && !error)) return <Loading error={error} />;
  if (!on)
    return (
      <div className="max-w-2xl">
        <PageTitle title="City outings" icon={Landmark} />
        <p className="rounded-2xl border bg-card p-5">City outings are not open yet. The organizers will open them closer to the conference.</p>
      </div>
    );
  return (
    <div>
      <PageTitle title="City outings" intro={`Meet other attendees and discover ${cityOf(p!.meta.location).city} together.`} icon={Landmark} />
      <CityOutings p={p!} />
    </div>
  );
}
