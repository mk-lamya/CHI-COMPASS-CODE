"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertOctagon, AlertTriangle, ArrowLeftRight, CheckCircle2, LogOut, Megaphone, Palette, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useProgramme } from "@/lib/programme";
import { useAdmin, type CountdownAnim } from "@/lib/store";
import { APP_DESIGNS, AUTO_KINDS, FEATURES, type AutoAnnounce } from "@/lib/shared-settings";
import { allAutoEvents } from "@/lib/day-schedule";
import type { Indexed } from "@/lib/programme";
import { FeedbackPanel, OutingsPanel, ReportsPanel } from "@/components/admin/feedback-reports";
import { BoardsPanel } from "@/components/admin/boards-panel";
import { AccessPanel } from "@/components/admin/access-panel";
import { NEEDS, forecastDay, generateAttendees, suggestSwap, type Forecast, type NeedId } from "@/lib/demo";
import { topicCounts } from "@/lib/recommend";
import { fmtDay, fmtTime } from "@/lib/format";
import { useHydrated } from "@/components/providers";
import { Btn, DayPicker, Loading, PageTitle, Segmented, Toggle } from "@/components/ui-bits";
import { Countdown } from "@/components/countdown";
import { STEP_UP_MS, useStepUp } from "@/components/step-up";
import { saveShared } from "@/components/settings-sync";
import { ClearAll } from "@/components/admin/clear-all";
import { HelpPanel, StatusPicker, useHelpDesk } from "@/components/admin/help-panel";
import { cn } from "@/lib/utils";

function Risk({ fill }: { fill: number | null }) {
  if (fill == null) return <span className="text-muted-foreground">No capacity data</span>;
  const pct = Math.round(fill * 100);
  if (fill >= 1.1)
    return (
      <span className="inline-flex items-center gap-1 font-bold text-destructive">
        <AlertOctagon aria-hidden className="size-4" /> Overflow likely ({pct}%)
      </span>
    );
  if (fill >= 0.9)
    return (
      <span className="inline-flex items-center gap-1 font-bold text-[var(--warn)]">
        <AlertTriangle aria-hidden className="size-4" /> At risk ({pct}%)
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-[var(--ok)]">
      <CheckCircle2 aria-hidden className="size-4" /> OK ({pct}%)
    </span>
  );
}

/** When the organiser last confirmed a code, and how long changes stay unlocked. Updates live and disappears when it runs out. */
function VerifiedNote({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  if (until <= now) return null;
  const at = new Date(until - STEP_UP_MS).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const left = Math.max(1, Math.ceil((until - now) / 60_000));
  return (
    <span className="block">
      Verified by email code at {at} · changes allowed for {left} more minute{left === 1 ? "" : "s"}
    </span>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-3xl font-bold">{value}</p>
      {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}

const ANIMS: { value: CountdownAnim; label: string; hint: string }[] = [
  { value: "fade", label: "Fade", hint: "Calm: new number fades in" },
  { value: "blur", label: "Blur-in", hint: "Number sharpens into focus" },
  { value: "bar", label: "Progress bars", hint: "Numbers still, color bars fill up" },
  { value: "highlight", label: "Highlight changes", hint: "Glow when minutes or hours change" },
  { value: "odometer", label: "Rolling digits", hint: "Only changed digits roll down" },
  { value: "flip", label: "Split-flap", hint: "Airport-board flip" },
  { value: "none", label: "No animation", hint: "Numbers just update" },
];

const TABS = ["Overview", "Room demand", "Access & inclusion", "Attendees", "Announcements", "Feedback", "Reports", "Outings", "Boards", "Help chats", "App controls"] as const;
type Tab = (typeof TABS)[number];
/** Tabs only the conference chair sees (the server enforces the same for their data and changes) */
const CHAIR_ONLY: Tab[] = ["Overview", "Access & inclusion", "Outings", "App controls"];

export default function Admin() {
  const router = useRouter();
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const admin = useAdmin();
  const [picked, setTab] = useState<Tab | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [needFilter, setNeedFilter] = useState<NeedId | "all" | "first">("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [text, setText] = useState("");
  const [level, setLevel] = useState<"info" | "urgent">("info");
  const [status, setStatus] = useState("");
  const [me, setMe] = useState<{ name: string; email: string; chair: boolean } | null>(null);
  const desk = useHelpDesk();
  // Team members don't see the chair's tabs; the open tab is the first one they may see until they pick another
  const tabs = TABS.filter((t) => !CHAIR_ONLY.includes(t) || me?.chair);
  const tab = picked && tabs.includes(picked) ? picked : tabs[0];
  // Every change needs a code emailed to the organiser (valid for 10 minutes once confirmed)
  const { guard, ui: codeDialog, until, reset } = useStepUp();
  /** A change for every attendee: confirmed by email code, saved on the server, then shown to all apps. */
  const change = (what: string, payload: object, done: string, after?: () => void) =>
    guard(what, async () => {
      setStatus("Saving…");
      const r = await saveShared(payload);
      if (r.ok) {
        setStatus(done);
        after?.();
      } else {
        if (r.stepUp) reset();
        setStatus(r.error);
      }
    });

  // Show which organiser is signed in
  useEffect(() => {
    let live = true;
    fetch("/api/admin/session", { cache: "no-store" })
      .then((r) => {
        // Signed out elsewhere, or the password was reset: back to the sign-in page
        if (r.status === 401 && live) router.replace("/admin/login");
        return r.ok ? r.json() : null;
      })
      .then((d) => live && d?.email && setMe({ name: d.name, email: d.email, chair: !!d.chair }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [router]);

  const d = day ?? p?.days[1] ?? p?.days[0] ?? "";
  const people = useMemo(() => (p ? generateAttendees(p) : []), [p]);
  const forecast = useMemo(() => (p ? forecastDay(d, people, p) : []), [p, people, d]);
  const risky = useMemo(() => forecast.filter((f) => (f.fill ?? 0) >= 0.9).sort((a, b) => (b.fill ?? 0) - (a.fill ?? 0)), [forecast]);
  const topicDemand = useMemo(() => {
    if (!p) return [];
    const supply = topicCounts(p);
    const demand: Record<string, number> = {};
    people.forEach((a) => a.interests.forEach((t) => (demand[t] = (demand[t] ?? 0) + 1)));
    return p.topics
      .map((t) => ({ topic: t.label, interested: demand[t.id] ?? 0, sessions: supply[t.id] ?? 0, perSession: Math.round((demand[t.id] ?? 0) / Math.max(1, supply[t.id] ?? 0)) }))
      .sort((a, b) => b.perSession - a.perSession)
      .slice(0, 10);
  }, [p, people]);
  const filtered = useMemo(
    () =>
      people.filter(
        (a) =>
          (needFilter === "all" || (needFilter === "first" ? a.firstTimer : a.needs.includes(needFilter))) &&
          (!q || a.id.toLowerCase().includes(q.toLowerCase()))
      ),
    [people, needFilter, q]
  );

  if (!p || !ready) return <Loading error={error} />;
  const tz = p.meta.tz;
  const withNeeds = people.filter((a) => a.needs.length).length;
  const firstTimers = people.filter((a) => a.firstTimer).length;
  const PAGE = 20;
  const pageRows = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const pct = (n: number) => `${Math.round((n / people.length) * 100)}%`;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Organizer dashboard" intro="Anticipate crowding, plan access services, and keep attendees informed." />
        <div className="flex flex-wrap items-center gap-3">
          {me && (
            <p className="text-sm text-muted-foreground">
              Signed in as <strong className="text-foreground">{me.name}</strong> ({me.email}){me.chair ? " · Conference chair" : " · Organizing team"}
              <VerifiedNote until={until} />
            </p>
          )}
          <StatusPicker desk={desk} />
          <Btn
            variant="outline"
            className="rounded-full"
            onClick={async () => {
              await fetch("/api/admin/session", { method: "DELETE" }).catch(() => {});
              router.replace("/");
            }}
          >
            <LogOut aria-hidden className="size-5" /> Sign out
          </Btn>
        </div>
      </div>
      <div role="tablist" aria-label="Dashboard sections" className="mb-6 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              if (t === "Help chats") desk.clearAlert();
            }}
            className={cn("min-h-11 shrink-0 rounded-lg border px-4 font-medium", tab === t ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {t}
            {t === "Help chats" && desk.unread > 0 && <span className="ml-2 rounded-full bg-[var(--warn)] px-2 py-0.5 text-xs font-bold text-white">{desk.unread}<span className="sr-only"> unread</span></span>}
          </button>
        ))}
      </div>
      <p role="status" className="mb-4 rounded-xl border border-[var(--warn)] p-3 font-bold empty:hidden">
        {tab !== "Help chats" && desk.alert}
      </p>
      {tab === "Help chats" && <HelpPanel desk={desk} />}

      {tab === "Overview" && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Registered (synthetic)" value={people.length.toLocaleString("en-US")} />
            <Stat label="First-timers" value={pct(firstTimers)} sub={`${firstTimers.toLocaleString("en-US")} people`} />
            <Stat label="Access needs (synthetic)" value={pct(withNeeds)} sub={`${withNeeds.toLocaleString("en-US")} people`} />
            <Stat label="Checked in" value={admin.checkedIn.length.toLocaleString("en-US")} sub="from the Attendees tab" />
          </div>
          <section aria-labelledby="supply-h" className="space-y-3">
            <h2 id="supply-h" className="text-2xl font-bold">
              Most under-served topics
            </h2>
            <p className="text-muted-foreground">Interested attendees per session on that topic. High numbers suggest adding sessions or bigger rooms.</p>
            <div className="h-80 rounded-xl border p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicDemand} layout="vertical" margin={{ left: 8, right: 24 }}>
                  <CartesianGrid horizontal={false} strokeOpacity={0.25} />
                  <XAxis type="number" tick={{ fill: "currentColor", fontSize: 12 }} />
                  <YAxis type="category" dataKey="topic" width={170} tick={{ fill: "currentColor", fontSize: 12 }} />
                  <Tooltip
                    cursor={{ fillOpacity: 0.08 }}
                    contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", borderRadius: 8, border: "1px solid var(--border)" }}
                    formatter={(v) => [`${v} interested per session`, ""]}
                  />
                  <Bar dataKey="perSession" fill="var(--primary)" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary className="min-h-11 py-2 font-medium">Show as a table</summary>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b">
                    <th scope="col" className="py-2">Topic</th>
                    <th scope="col">Interested</th>
                    <th scope="col">Sessions</th>
                    <th scope="col">Per session</th>
                  </tr>
                </thead>
                <tbody>
                  {topicDemand.map((r) => (
                    <tr key={r.topic} className="border-b">
                      <th scope="row" className="py-2 font-normal">{r.topic}</th>
                      <td>{r.interested}</td>
                      <td>{r.sessions}</td>
                      <td>{r.perSession}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>
        </div>
      )}

      {tab === "Room demand" && (
        <section aria-labelledby="rooms-h" className="space-y-4">
          <h2 id="rooms-h" className="text-2xl font-bold">
            Forecast room demand: {fmtDay(d, "long")}
          </h2>
          <p className="max-w-prose rounded-xl border bg-card p-3 text-sm">
            <strong>What this is for:</strong> spotting rooms that will be too small before it happens, so you can swap rooms or open an overflow room. It’s a forecast from synthetic attendees, not real registrations.
          </p>
          <DayPicker days={p.days} value={d} onChange={setDay} />
          <p className="max-w-prose text-muted-foreground">
            Expected attendance comes from each attendee&apos;s interests and energy level, spread across parallel sessions. {risky.length} session
            {risky.length === 1 ? " is" : "s are"} at or above 90% of room capacity.
          </p>
          <div className="scroll-table overflow-x-auto rounded-xl border" tabIndex={0} role="region" aria-label="Room demand table (scrolls horizontally)">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Sessions at risk of overflowing, with suggested room swaps</caption>
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="p-3">Time</th>
                  <th scope="col" className="p-3">Session</th>
                  <th scope="col" className="p-3">Room (capacity)</th>
                  <th scope="col" className="p-3">Expected</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">Suggestion</th>
                </tr>
              </thead>
              <tbody>
                {risky.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-3">No sessions at risk on this day.</td>
                  </tr>
                )}
                {risky.map((f: Forecast) => {
                  const swap = suggestSwap(f, forecast);
                  const room = f.s.r != null ? p.roomById.get(f.s.r) : undefined;
                  const swapRoom = swap?.s.r != null ? p.roomById.get(swap.s.r) : undefined;
                  return (
                    <tr key={f.s.id} className="border-t align-top">
                      <td className="p-3 whitespace-nowrap">{fmtTime(f.s.st, tz)}</td>
                      <th scope="row" className="p-3 font-medium">{f.s.n}</th>
                      <td className="p-3">{room ? `${room.n} (${room.cap ?? "?"})` : "Not set"}</td>
                      <td className="p-3">{f.expected}</td>
                      <td className="p-3"><Risk fill={f.fill} /></td>
                      <td className="p-3">
                        {swap && swapRoom ? (
                          <span className="inline-flex items-start gap-1">
                            <ArrowLeftRight aria-hidden className="mt-0.5 size-4 shrink-0" />
                            Swap rooms with “{swap.s.n}” in {swapRoom.n} ({swapRoom.cap}, expecting {swap.expected})
                          </span>
                        ) : (
                          "Open an overflow room with a live stream"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "Access & inclusion" && <AccessPanel p={p} people={people} day={d} setDay={setDay} />}

      {tab === "Attendees" && (
        <section aria-labelledby="att-h" className="space-y-4">
          <h2 id="att-h" className="text-2xl font-bold">
            Attendees (pseudonymous)
          </h2>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="aq" className="mb-1 block text-sm font-medium">Search ID</label>
              <input id="aq" value={q} onChange={(e) => (setQ(e.target.value), setPage(0))} className="min-h-11 rounded-lg border-2 bg-background px-3" placeholder="A-0042" />
            </div>
            <div>
              <label htmlFor="af" className="mb-1 block text-sm font-medium">Filter</label>
              <select id="af" value={needFilter} onChange={(e) => (setNeedFilter(e.target.value as NeedId | "all" | "first"), setPage(0))} className="min-h-11 rounded-lg border-2 bg-background px-3">
                <option value="all">Everyone</option>
                <option value="first">First-timers</option>
                {NEEDS.map((n) => (
                  <option key={n.id} value={n.id}>Needs: {n.label}</option>
                ))}
              </select>
            </div>
            <p role="status" className="pb-2 text-sm text-muted-foreground">{filtered.length.toLocaleString("en-US")} attendees</p>
          </div>
          <div className="scroll-table overflow-x-auto rounded-xl border" tabIndex={0} role="region" aria-label="Attendee table (scrolls horizontally)">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="p-3">ID</th>
                  <th scope="col" className="p-3">Role</th>
                  <th scope="col" className="p-3">Region</th>
                  <th scope="col" className="p-3">First CHI</th>
                  <th scope="col" className="p-3">Access needs</th>
                  <th scope="col" className="p-3">Check-in</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((a) => {
                  const inn = admin.checkedIn.includes(a.id);
                  return (
                    <tr key={a.id} className="border-t">
                      <th scope="row" className="p-3 font-mono font-medium">{a.id}</th>
                      <td className="p-3">{a.role}</td>
                      <td className="p-3">{a.region}</td>
                      <td className="p-3">{a.firstTimer ? "Yes" : "No"}</td>
                      <td className="p-3">{a.needs.length ? a.needs.map((n) => NEEDS.find((x) => x.id === n)?.label).join(", ") : "None"}</td>
                      <td className="p-3">
                        <button
                          onClick={() => guard(inn ? `undo the check-in for ${a.id}` : `check in ${a.id}`, () => admin.toggleCheckIn(a.id))}
                          aria-pressed={inn}
                          aria-label={`${inn ? "Undo check-in for" : "Check in"} ${a.id}`}
                          className={cn("min-h-11 rounded-lg border px-3 font-medium", inn ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
                        >
                          {inn ? "Checked in" : "Check in"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <nav aria-label="Attendee pages" className="flex items-center gap-3">
            <Btn variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Btn>
            <span>Page {page + 1} of {Math.max(1, Math.ceil(filtered.length / PAGE))}</span>
            <Btn variant="outline" disabled={(page + 1) * PAGE >= filtered.length} onClick={() => setPage(page + 1)}>Next</Btn>
          </nav>
        </section>
      )}

      {tab === "App controls" && me?.chair && (
        <section aria-labelledby="ctl-h" className="max-w-3xl space-y-4">
          <h2 id="ctl-h" className="text-2xl font-bold">
            App controls
          </h2>
          <p className="text-muted-foreground">Turn attendee app features on or off. Changes apply to every attendee’s app within about 15 seconds.</p>
          <div className="space-y-4 rounded-2xl border bg-card p-5">
            <Segmented
              legend="Default app design"
              value={admin.appStyle ?? "compass"}
              onChange={(v) =>
                change("change the default app design", { appStyle: v }, `Default app design: ${APP_DESIGNS.find((d) => d.value === v)?.label}.`)
              }
              options={APP_DESIGNS}
            />
            <p className="text-sm text-muted-foreground">
              The look attendees get by default: typefaces, shapes, colors, cards and navigation. Each attendee can choose another design in their own
              Settings, saved only on their device; text size, contrast and the light or dark theme always follow their own settings.
            </p>
          </div>
          <fieldset className="space-y-3 rounded-2xl border bg-card p-5">
            <legend className="sr-only">Optional features</legend>
            <p aria-hidden className="text-lg font-bold">Optional features</p>
            <p className="text-sm text-muted-foreground">All off by default. Each one appears in every attendee’s app as soon as you turn it on.</p>
            {FEATURES.map((ft) => (
              <Toggle
                key={ft.id}
                label={ft.label}
                hint={ft.hint}
                checked={!!admin.features?.[ft.id]}
                onChange={(on) => change(`${on ? "turn on" : "turn off"} ${ft.label.toLowerCase()}`, { feature: ft.id, enabled: on }, `${ft.label} ${on ? "enabled" : "disabled"} for all attendees.`)}
              />
            ))}
          </fieldset>
          <fieldset className="space-y-3 rounded-2xl border bg-card p-5">
            <legend className="sr-only">Automatic announcements</legend>
            <p aria-hidden className="text-lg font-bold">Automatic announcements</p>
            <p className="text-sm text-muted-foreground">
              Sent by the app from the program’s timetable, like your own announcements: a banner in every open app and a phone notification for
              attendees who turned them on.
            </p>
            {AUTO_KINDS.map((k) => (
              <Toggle
                key={k.id}
                label={k.label}
                hint={k.hint}
                checked={admin.autoAnnounce?.[k.id] ?? true}
                onChange={(on) => change(`${on ? "turn on" : "turn off"} automatic ${k.label.toLowerCase()} announcements`, { autoAnnounce: { [k.id]: on } }, `Automatic ${k.label.toLowerCase()} announcements ${on ? "on" : "off"}.`)}
              />
            ))}
            <AutoPreview p={p} on={admin.autoAnnounce} />
          </fieldset>
          <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4 rounded-2xl border bg-card p-5">
            <span className="flex items-start gap-3">
              <Palette aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
              <span>
                <span className="block text-lg font-bold">Color palettes in Settings</span>
                <span className="block text-sm text-muted-foreground">
                  Lets attendees pick their own light background and dark-mode accent. When off, the pickers are hidden and everyone sees the default colors.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={admin.palettesEnabled}
              onChange={(e) => {
                const on = e.target.checked;
                change(on ? "turn on color palettes" : "turn off color palettes", { palettesEnabled: on }, on ? "Color palettes enabled for all attendees." : "Color palettes disabled for all attendees. Default colors restored.");
              }}
              className="mt-1 size-6 shrink-0 accent-[var(--primary)]"
            />
          </label>
          <div className="rounded-2xl border bg-card p-5">
            <Segmented
              legend="Home banner layout"
              value={admin.homeLayout}
              onChange={(l) =>
                change(
                  "change the home layout",
                  { homeLayout: l },
                  l === "banner" ? "Home for all attendees: countdown in the banner, shortcut tiles shown." : l === "strip" ? "Home for all attendees: countdown below the banner, shortcut tiles hidden." : "Home for all attendees: no countdown and no shortcut tiles."
                )
              }
              options={[
                { value: "banner", label: "Countdown in banner", hint: "Top-right of the banner, with the 4 shortcut tiles" },
                { value: "strip", label: "Countdown below banner", hint: "Shortcut tiles hidden, countdown in a strip under the banner" },
                { value: "none", label: "No countdown", hint: "The banner, the feature cards, then “Your day”: no countdown and no shortcut tiles" },
              ]}
            />
          </div>
          <div className="space-y-5 rounded-2xl border bg-card p-5">
            <Segmented
              legend="Countdown animation"
              value={admin.countdownAnim}
              onChange={(a) =>
                change("change the countdown animation", { countdownAnim: a }, `Countdown animation for all attendees: ${ANIMS.find((x) => x.value === a)?.label}.`)
              }
              options={ANIMS}
            />
            <div className="rounded-2xl border border-dashed p-5">
              <p className="mb-3 text-sm font-bold text-muted-foreground uppercase">Live preview</p>
              <Countdown p={p} variant="strip" />
            </div>
          </div>
          <p role="status" className="font-medium empty:hidden">
            {status}
          </p>
        </section>
      )}

      {tab === "Feedback" && <FeedbackPanel enabled={!!admin.features?.feedback} />}
      {tab === "Outings" && me?.chair && <OutingsPanel enabled={!!admin.features?.outings} />}
      {tab === "Boards" && <BoardsPanel features={admin.features} guard={guard} reset={reset} />}
      {tab === "Reports" && <ReportsPanel enabled={!!admin.features?.reportIssue} guard={guard} reset={reset} />}

      {tab === "Announcements" && (
        <section aria-labelledby="ann-h" className="max-w-4xl space-y-4">
          <h2 id="ann-h" className="text-2xl font-bold">
            Send an announcement
          </h2>
          <p className="text-muted-foreground">
            Announcements appear at the top of every attendee’s app within about 15 seconds.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const msg = text.trim();
              if (!msg) return;
              change("publish this announcement", { announce: { text: msg, level } }, "Announcement published.", () => setText(""));
            }}
          >
            <label htmlFor="ann" className="block font-bold">Message</label>
            <textarea id="ann" value={text} onChange={(e) => setText(e.target.value)} maxLength={240} rows={3} className="w-full rounded-lg border-2 bg-background p-3" placeholder="e.g. Room 111 is full. The session is live-streamed in Room 112." />
            <fieldset className="flex gap-4">
              <legend className="mb-1 font-bold">Priority</legend>
              {(["info", "urgent"] as const).map((l) => (
                <label key={l} className="inline-flex min-h-11 items-center gap-2">
                  <input type="radio" name="level" checked={level === l} onChange={() => setLevel(l)} className="size-5 accent-[var(--primary)]" />
                  {l === "info" ? "Information" : "Urgent"}
                </label>
              ))}
            </fieldset>
            <Btn type="submit" disabled={!text.trim()}>
              <Megaphone aria-hidden className="size-5" /> Publish
            </Btn>
            <p role="status" className="font-medium empty:hidden">{status}</p>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <h3 className="text-xl font-bold">Published</h3>
            <ClearAll
              count={admin.announcements.length}
              what="announcements"
              onConfirm={() => change("remove all announcements", { clearAnnouncements: true }, "All announcements removed.")}
            />
          </div>
          {admin.announcements.length === 0 ? (
            <p className="text-muted-foreground">None yet.</p>
          ) : (
            <ul className="space-y-2">
              {admin.announcements.map((a) => (
                <li key={a.id} className="flex items-start gap-3 rounded-lg border p-3">
                  <span className="flex-1">
                    <span className="font-bold">{a.level === "urgent" ? "Urgent: " : "Info: "}</span>
                    {a.text}
                    <span className="block text-sm text-muted-foreground">{new Date(a.at).toLocaleString("en-US")}</span>
                  </span>
                  <button onClick={() => change("delete this announcement", { removeAnnouncement: a.id }, "Announcement deleted.")} aria-label={`Delete announcement: ${a.text}`} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted">
                    <Trash2 aria-hidden className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {codeDialog}
    </div>
  );
}

/** What the automatic announcements will say, and when: the next few (or the first day's, outside the conference). */
function AutoPreview({ p, on }: { p: Indexed | null; on?: AutoAnnounce }) {
  const [now, setNow] = useState(0);
  // Read the clock after mount (not while pre-rendering), and again every minute
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => (clearTimeout(first), clearInterval(t));
  }, []);
  if (!p || !now) return null;
  const all = allAutoEvents(p).filter((e) => on?.[e.kind] ?? true);
  const upcoming = all.filter((e) => e.at > now);
  const list = upcoming.length ? upcoming.slice(0, 5) : all.filter((e) => p.dayOf(e.at) === p.days[0]);
  if (!list.length) return <p className="text-sm text-muted-foreground">All automatic announcements are off.</p>;
  return (
    <div className="rounded-xl bg-muted/60 p-4">
      <p className="text-sm font-bold">{upcoming.length ? "Coming up" : `The conference is over. On ${fmtDay(p.days[0], "long")} they said:`}</p>
      <ul className="mt-2 space-y-2 text-sm">
        {list.map((e) => (
          <li key={e.key} className="flex gap-3">
            <span className="w-28 shrink-0 font-semibold tabular-nums">
              {upcoming.length ? `${fmtDay(p.dayOf(e.at))} ` : ""}
              {fmtTime(e.at, p.meta.tz, true)}
            </span>
            <span>{e.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
