"use client";
import { useMemo, useState } from "react";
import { Bell, CheckCircle2, ChevronDown, Siren } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useAdmin } from "@/lib/store";
import { useHydrated } from "@/components/providers";
import { Btn, Loading, PageTitle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { ISSUE_KINDS, type MyReport, type ReportStatus } from "@/lib/issues";
import { deviceKey, useLive } from "@/components/connect/common";
import { useNotifications } from "@/components/notifications";
import { cn } from "@/lib/utils";

const MY_STATUS: Record<ReportStatus, { label: string; cls: string }> = {
  open: { label: "Sent", cls: "bg-[#f4b32b]/25 text-[#5a3a00] dark:text-[#f6c86a]" },
  acknowledged: { label: "On it", cls: "bg-primary/10 text-primary" },
  resolved: { label: "Solved", cls: "border border-[var(--ok)] bg-card text-[var(--ok)]" },
};

/** "What is wrong?" shows this many problems (plus the chosen one) until "Show all" is pressed. */
const KINDS_FOLDED = 4;

/** Tell the organisers about a problem in a room. They get an email at once and don't see who reported it. */
export default function ReportPage() {
  const ready = useHydrated();
  const enabled = useAdmin((s) => s.features?.reportIssue);
  const { data: p, error } = useProgramme();
  // ?room=… prefills the room (from a session card)
  const [room, setRoom] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("room") ?? "";
    } catch {
      return "";
    }
  });
  const [kind, setKind] = useState("");
  const [allKinds, setAllKinds] = useState(false);
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const notify = useNotifications();
  const { data: mine, load } = useLive<MyReport[]>(enabled ? "/api/reports" : null, 20000);
  const rooms = useMemo(() => (p ? [...new Set(p.rooms.map((r) => r.n).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : []), [p]);

  if (!ready || (!p && !error)) return <Loading error={error} />;
  if (!enabled)
    return (
      <div className="page-in w-full">
        <PageTitle title="Report a problem" icon={Siren} />
        <p className="rounded-2xl border bg-card p-5">Reporting is not open right now. For anything urgent, please speak to a volunteer at the registration desk.</p>
      </div>
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !kind) return setStatus("Choose the room and what is wrong.");
    setBusy(true);
    setStatus("Sending…");
    try {
      const r = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json", "x-device-key": deviceKey() }, body: JSON.stringify({ room, kind, details }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Could not send the report.");
      setSent(true);
      load();
      setStatus("");
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-in w-full">
      <PageTitle title="Report a problem" intro="Something wrong in a room? Tell the organizing team. They are notified right away." icon={Siren} />
      <PageBanner id="tab-report" alt="Volunteers at a conference information and help desk" focus="upper" />
      <p className="mb-4 rounded-2xl border border-[var(--warn)] bg-card p-4 text-sm">
        <b>In an emergency</b>, call the venue emergency number or speak to the nearest volunteer or staff member. Don’t wait for a reply here.
      </p>
      {sent ? (
        <div role="status" className="space-y-3 rounded-2xl border bg-card p-5">
          <p className="flex items-start gap-3">
            <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0 text-[var(--ok)]" />
            <span>
              <span className="block font-bold">Thank you. The organizers have been told about {room}.</span>
              <span className="text-muted-foreground">{notify.state === "on" ? "You’ll get a notification when they’re on it and when it’s solved." : "You can follow it below."}</span>
            </span>
          </p>
          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
            {notify.state === "off" && (
              <Btn onClick={notify.enable} className="justify-center">
                <Bell aria-hidden className="size-5" /> Notify me when it’s solved
              </Btn>
            )}
            <Btn variant="outline" onClick={() => (setSent(false), setKind(""), setDetails(""))} className="justify-center">
              Report another problem
            </Btn>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6 rounded-2xl border bg-card p-5">
          <div>
            <label htmlFor="rp-room" className="mb-1 block font-bold">
              Room
            </label>
            <select id="rp-room" value={room} onChange={(e) => setRoom(e.target.value)} required className="min-h-11 w-full rounded-lg border-2 bg-background px-3">
              <option value="">Choose a room</option>
              {room && !rooms.includes(room) && <option value={room}>{room}</option>}
              {rooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="Hallway or common area">Hallway or common area</option>
            </select>
          </div>
          <fieldset>
            <legend className="mb-2 font-bold">What is wrong?</legend>
            <div id="rp-kinds" className="grid gap-2 sm:grid-cols-2">
              {Object.entries(ISSUE_KINDS)
                .filter(([id], i) => allKinds || i < KINDS_FOLDED || id === kind)
                .map(([id, label]) => (
                <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10">
                  <input type="radio" name="kind" value={id} checked={kind === id} onChange={() => setKind(id)} className="size-5 accent-[var(--primary)]" />
                  {label}
                </label>
              ))}
            </div>
            {Object.keys(ISSUE_KINDS).length > KINDS_FOLDED && (
              <Btn type="button" variant="outline" className="mt-3 rounded-full" aria-expanded={allKinds} aria-controls="rp-kinds" onClick={() => setAllKinds(!allKinds)}>
                <ChevronDown aria-hidden className={cn("size-5 transition-transform", allKinds && "rotate-180")} />
                {allKinds ? "Show fewer problems" : `Show all ${Object.keys(ISSUE_KINDS).length} problems`}
              </Btn>
            )}
          </fieldset>
          <div>
            <label htmlFor="rp-details" className="mb-1 block font-bold">
              Details (optional)
            </label>
            <textarea id="rp-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={3} placeholder="e.g. No captions on the left screen" className="w-full rounded-lg border-2 bg-background p-3" />
            <p className="mt-1 text-sm text-muted-foreground">The organizers don’t see who reported it. Please don’t include names.</p>
          </div>
          <Btn type="submit" disabled={busy}>
            <Siren aria-hidden className="size-5" /> Send to organizers
          </Btn>
          <p role="status" className="font-medium empty:hidden">
            {status}
          </p>
        </form>
      )}
      {!!mine?.length && (
        <section aria-labelledby="mine-h" className="mt-8 space-y-3">
          <h2 id="mine-h" className="text-xl font-bold">
            Your reports
          </h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {mine.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{r.room}</span>
                  <span className="text-sm text-muted-foreground">{ISSUE_KINDS[r.kind] ?? r.kind}</span>
                </span>
                <span className={cn("rounded-full px-3 py-1 text-sm font-bold", MY_STATUS[r.status].cls)}>{MY_STATUS[r.status].label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
