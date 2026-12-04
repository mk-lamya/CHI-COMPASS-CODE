"use client";
import { refreshPush } from "@/components/notifications";
import { deviceKey } from "@/components/connect/common";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarDays, Clock, Footprints, Landmark, MapPin, MessagesSquare, Plus, ShieldCheck, Users, X } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import { useAdmin, useApp } from "@/lib/store";

/** Ready-made ways for an outing group to find each other (the first one = nothing). */
const FIND_ME = ["", "I’ll wear my CHI badge", "Look for the green CHI tote bag", "Wave at the meeting point, I’ll be on time", "Message me in the outing’s group chat", "I use a wheelchair, look for me by the entrance"];
import { Btn } from "@/components/ui-bits";
import { ACCESS, PACE, cityOf, type Access, type OutingPublic, type Pace, type Place } from "@/lib/outings";
import { fmtDay, fmtTime } from "@/lib/format";
import { nameReady } from "@/components/card-fields";
import { cn } from "@/lib/utils";
import { Photo, cityKey, photo } from "@/components/photo";

const LOCAL = "chi-compass-outings"; // this device's private key and "how to find me" note
type Local = { key: string; contact: string };
const readLocal = (): Local => {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL) ?? "null");
    if (v?.key) return v;
  } catch {}
  return { key: crypto.randomUUID() + crypto.randomUUID(), contact: "" };
};
const saveLocal = (l: Local) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(l));
  } catch {}
};
const shiftDay = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const mapsUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/**
 * City outings: attendees offer to visit a place in the host city at a day and time; others join the group.
 * People only see each other's "how to find me" note once they are in the same group.
 */
export function CityOutings({ p }: { p: Indexed }) {
  const { card, saved } = useApp();
  const chatOn = !!useAdmin((s) => s.features?.chat);
  const { city, places } = useMemo(() => cityOf(p.meta.location), [p]);
  const placeById = useMemo(() => new Map(places.map((x) => [x.id, x])), [places]);
  const days = useMemo(() => (p.days.length ? [shiftDay(p.days[0], -1), ...p.days, shiftDay(p.days[p.days.length - 1], 1)] : []), [p]);
  const [local, setLocal] = useState<Local>(readLocal);
  const [list, setList] = useState<OutingPublic[] | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [placeFilter, setPlaceFilter] = useState("");
  const [form, setForm] = useState<null | { placeId: string; other: string; day: string; time: string; meet: string; max: number; pace: Pace; access: Access; note: string; name: string }>(null);

  const call = useCallback(
    async (method: "GET" | "POST" | "PATCH", body?: object) => {
      const r = await fetch("/api/outings", { method, cache: "no-store", headers: { "Content-Type": "application/json", "x-outing-key": local.key, "x-device-key": deviceKey() }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Something went wrong (${r.status}).`);
      if (method !== "GET") refreshPush();
      setList(j);
      setError("");
      return j as OutingPublic[];
    },
    [local.key]
  );
  useEffect(() => {
    const load = () => call("GET").catch((e: Error) => setError(e.message));
    const first = setTimeout(load, 0);
    const t = setInterval(load, 30000);
    return () => (clearTimeout(first), clearInterval(t));
  }, [call]);

  /** Sessions in the attendee's plan that overlap an outing (so they can choose a better time). */
  const clashes = (day: string, time: string, minutes: number) => {
    if (!day || !time) return [];
    const a = toMin(time), b = a + minutes;
    return saved
      .map((id) => p.sessionById.get(id))
      .filter((s) => s && p.dayOf(s.st) === day)
      .filter((s) => {
        const st = toMin(fmtTime(s!.st, p.meta.tz, true)), en = toMin(fmtTime(s!.en, p.meta.tz, true));
        return st < b && en > a;
      }) as NonNullable<ReturnType<typeof p.sessionById.get>>[];
  };
  const minutesOf = (o: { placeId: string | null }) => (o.placeId && placeById.get(o.placeId)?.minutes) || 120;

  const open = (placeId = places[0]?.id ?? "other") =>
    setForm({ placeId, other: "", day: days.includes(p.dayOf(Date.now())) ? p.dayOf(Date.now()) : days[0] ?? "", time: "18:30", meet: "", max: 6, pace: "steady", access: placeById.get(placeId)?.access ?? "partly", note: "", name: card.name });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const place = form.placeId === "other" ? form.other.trim() : placeById.get(form.placeId)?.name ?? "";
    setStatus("Saving…");
    try {
      saveLocal(local);
      await call("POST", { ...form, place, placeId: form.placeId === "other" ? null : form.placeId, contact: local.contact });
      setForm(null);
      setStatus(`Your outing to ${place} is listed. People who join will appear under “My outings”.`);
    } catch (err) {
      setStatus((err as Error).message);
    }
  };
  const act = async (o: OutingPublic, action: "join" | "leave") => {
    setStatus(action === "join" ? "Joining…" : "Updating…");
    try {
      saveLocal(local);
      await call("PATCH", { id: o.id, action, name: card.name, contact: local.contact });
      setStatus(action === "join" ? `You joined the outing to ${o.place}. Meet at ${o.meet}.` : o.mine === "host" ? `Your outing to ${o.place} was canceled.` : `You left the outing to ${o.place}.`);
    } catch (err) {
      setStatus((err as Error).message);
    }
  };

  const mine = (list ?? []).filter((o) => o.mine);
  const shown = (list ?? []).filter((o) => !o.mine && (!dayFilter || o.day === dayFilter) && (!placeFilter || (o.placeId ?? o.place) === placeFilter));
  const countFor = (pl: Place) => (list ?? []).filter((o) => o.placeId === pl.id).length;
  const field = "min-h-11 w-full rounded-lg border-2 bg-background px-3";

  const outingCard = (o: OutingPublic) => {
    const pl = o.placeId ? placeById.get(o.placeId) : undefined;
    const c = clashes(o.day, o.time, minutesOf(o));
    const full = o.people.length >= o.max;
    return (
      <li key={o.id} className="space-y-2 rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-start gap-2">
          <h3 className="flex-1 text-lg font-bold">{o.place}</h3>
          <span className={cn("rounded-full px-3 py-0.5 text-sm font-bold", full ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground")}>
            {o.people.length}/{o.max} going{full ? " · full" : ""}
          </span>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays aria-hidden className="size-4" /> {fmtDay(o.day, "long")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock aria-hidden className="size-4" /> {o.time}
            {pl && ` · about ${Math.round(pl.minutes / 30) / 2} h`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden className="size-4" /> Meet: {o.meet}
          </span>
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Footprints aria-hidden className="size-4" /> {PACE[o.pace]}
          </span>
          <span>{ACCESS[o.access]}</span>
        </p>
        {o.note && <p className="text-sm">“{o.note}”</p>}
        <p className="text-sm">
          <span className="font-bold">Going: </span>
          {o.people.join(", ")} <span className="text-muted-foreground">(host: {o.host})</span>
        </p>
        {c.length > 0 && (
          <p className="flex items-start gap-1.5 text-sm font-medium text-[var(--warn)]">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> Overlaps {c.length === 1 ? `“${c[0].n}”` : `${c.length} sessions`} in your plan
          </p>
        )}
        {o.mine && o.contacts.length > 0 && (
          <div className="rounded-xl bg-muted p-3 text-sm">
            <p className="font-bold">How to find each other</p>
            <ul>
              {o.contacts.map((x) => (
                <li key={x.name}>
                  {x.name}: {x.contact}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {o.mine && chatOn && (
            <Link href={`/chat?t=ou:${o.id}`} className="lift inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#6a4fa3] px-4 font-bold text-white">
              <MessagesSquare aria-hidden className="size-5" /> Group chat<span className="sr-only"> for the outing to {o.place}</span>
            </Link>
          )}
          {o.mine ? (
            <Btn variant="outline" onClick={() => act(o, "leave")}>
              {o.mine === "host" ? "Cancel this outing" : "Leave this outing"}
              <span className="sr-only"> to {o.place}</span>
            </Btn>
          ) : (
            <Btn onClick={() => act(o, "join")} disabled={full || !nameReady(card)}>
              <Users aria-hidden className="size-5" /> Join<span className="sr-only"> the outing to {o.place} on {fmtDay(o.day, "long")}</span>
            </Btn>
          )}
          <a href={mapsUrl(`${o.meet}, ${city}`)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-medium text-primary underline">
            <MapPin aria-hidden className="size-4" /> Meeting point on a map<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </li>
    );
  };

  const formClash = form ? clashes(form.day, form.time, form.placeId === "other" ? 120 : placeById.get(form.placeId)?.minutes ?? 120) : [];
  return (
    <div className="space-y-8">
      <section aria-labelledby="out-intro" data-tour="outings-intro" className="overflow-hidden rounded-xl border bg-card">
        <Photo id={cityKey(p.meta.location)} alt={`${city}`} eager imgClassName="aspect-[3/1] sm:aspect-[4/1]" className="border-b pb-1" />
        <div className="p-5">
        <h2 id="out-intro" className="flex items-center gap-2 text-xl font-bold">
          <Landmark aria-hidden className="size-6 text-primary" /> Explore {city} together
        </h2>
        <p className="mt-1 text-muted-foreground">
          Going to see a historic place before or after the sessions? Offer an outing and others will join you, or join someone else’s. Groups meet at a public meeting point.
        </p>
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-muted p-3 text-sm">
          <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          <span>
            Meet in public places, tell someone where you are going, and keep valuables safe. Your “how to find me” note is shown only to people in your group, and the organizers can remove any outing.
          </span>
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block font-bold">Your name</span>
            {nameReady(card) ? (
              <span className="flex min-h-11 items-center">
                {card.name}
                <Link href="/card" className="ml-2 text-sm text-primary underline">
                  Change in Profile
                </Link>
              </span>
            ) : (
              <Link href="/card" className="flex min-h-11 items-center font-medium text-primary underline">
                Choose your full name in your Profile to join outings
              </Link>
            )}
          </label>
          <div>
            <label htmlFor="find-me" className="mb-1 block font-bold">
              How your group can find you (optional)
            </label>
            <select
              id="find-me"
              value={FIND_ME.includes(local.contact) || !local.contact ? local.contact : "__other"}
              onChange={(e) => {
                const next = { ...local, contact: e.target.value === "__other" ? " " : e.target.value };
                setLocal(next);
                saveLocal(next);
              }}
              className={field}
            >
              <option value="">Nothing, I’ll be at the meeting point</option>
              {FIND_ME.slice(1).map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
              <option value="__other">Something else (write it)…</option>
            </select>
            {local.contact && !FIND_ME.includes(local.contact) && (
              <input
                aria-label="How your group can find you, in your words"
                value={local.contact.trimStart()}
                onChange={(e) => setLocal({ ...local, contact: e.target.value })}
                onBlur={() => saveLocal(local)}
                maxLength={120}
                placeholder="e.g. green CHI tote bag, or a messaging handle"
                className={cn(field, "mt-2")}
              />
            )}
            {chatOn && <p className="mt-1 text-sm text-muted-foreground">Each outing also has a group chat for the people going.</p>}
          </div>
        </div>
        </div>
      </section>

      <p role="status" className="font-medium empty:hidden">
        {status}
      </p>
      {error && <p role="alert">{error}</p>}

      {mine.length > 0 && (
        <section aria-labelledby="out-mine" className="space-y-3">
          <h2 id="out-mine" className="text-2xl font-bold">
            My outings
          </h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {mine.map((o) => (
              outingCard(o)
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="out-new" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="out-new" className="text-2xl font-bold">
            Outings planned
          </h2>
          {!form && (
            <Btn onClick={() => open()} disabled={!nameReady(card)}>
              <Plus aria-hidden className="size-5" /> Offer an outing
            </Btn>
          )}
        </div>

        {form && (
          <form onSubmit={submit} aria-labelledby="out-form-h" className="space-y-4 rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 id="out-form-h" className="text-xl font-bold">
                Offer an outing
              </h3>
              <button type="button" onClick={() => setForm(null)} aria-label="Close the form" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted">
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-bold">Place</span>
                <select value={form.placeId} onChange={(e) => setForm({ ...form, placeId: e.target.value, access: placeById.get(e.target.value)?.access ?? form.access })} className={field}>
                  {places.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                  <option value="other">Somewhere else…</option>
                </select>
              </label>
              {form.placeId === "other" && (
                <label className="block">
                  <span className="mb-1 block font-bold">Which place?</span>
                  <input value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} required maxLength={80} className={field} />
                </label>
              )}
              <label className="block">
                <span className="mb-1 block font-bold">Day</span>
                <select value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} className={field}>
                  {days.map((d, i) => (
                    <option key={d} value={d}>
                      {fmtDay(d, "long")}
                      {i === 0 ? " (day before)" : i === days.length - 1 ? " (day after)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block font-bold">Start time ({city} time)</span>
                <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required className={field} />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block font-bold">Meeting point</span>
                <input value={form.meet} onChange={(e) => setForm({ ...form, meet: e.target.value })} required maxLength={120} placeholder="e.g. Main entrance of the convention center" className={field} />
              </label>
              <label className="block">
                <span className="mb-1 block font-bold">Group size (including you)</span>
                <input type="number" min={2} max={12} value={form.max} onChange={(e) => setForm({ ...form, max: Number(e.target.value) })} className={field} />
              </label>
              <label className="block">
                <span className="mb-1 block font-bold">Pace</span>
                <select value={form.pace} onChange={(e) => setForm({ ...form, pace: e.target.value as Pace })} className={field}>
                  {Object.entries(PACE).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block font-bold">Access</span>
                <select value={form.access} onChange={(e) => setForm({ ...form, access: e.target.value as Access })} className={field}>
                  {Object.entries(ACCESS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block font-bold">Note (optional)</span>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={300} placeholder="e.g. Tickets needed, I booked the 18:30 slot; dinner after" className={field} />
              </label>
            </div>
            {formClash.length > 0 && (
              <p className="flex items-start gap-1.5 text-sm font-medium text-[var(--warn)]">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> This time overlaps {formClash.length === 1 ? `“${formClash[0].n}”` : `${formClash.length} sessions`} in your plan.
              </p>
            )}
            <Btn type="submit">Publish outing</Btn>
          </form>
        )}

        <form role="search" aria-label="Filter outings" className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
          <label className="block">
            <span className="mb-1 block font-bold">Day</span>
            <select value={dayFilter} onChange={(e) => setDayFilter(e.target.value)} className={field}>
              <option value="">All days</option>
              {days.map((d) => (
                <option key={d} value={d}>
                  {fmtDay(d, "long")}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-bold">Place</span>
            <select value={placeFilter} onChange={(e) => setPlaceFilter(e.target.value)} className={field}>
              <option value="">All places</option>
              {places.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        </form>
        {!list ? (
          <p className="text-muted-foreground">Loading outings…</p>
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-5 text-muted-foreground">No outings {dayFilter || placeFilter ? "match these filters" : "yet"}. Be the first: offer one and others can join you.</p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {shown.map((o) => (
              outingCard(o)
            ))}
          </ul>
        )}
      </section>

      {places.length > 0 && (
        <section aria-labelledby="out-places" data-tour="outings-places" className="space-y-3">
          <h2 id="out-places" className="text-2xl font-bold">
            Places worth a visit in {city}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {places.map((pl) => {
              const n = countFor(pl);
              return (
                <li key={pl.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
                  {photo(`${city.toLowerCase()}/${pl.id}`) && (
                    <Photo id={`${city.toLowerCase()}/${pl.id}`} alt={pl.name} imgClassName="aspect-[16/10]" className="border-b pb-1" />
                  )}
                  <div className="flex flex-1 flex-col gap-2 p-4">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-full bg-accent px-2.5 py-0.5 font-bold text-accent-foreground">{pl.kind}</span>
                    <span className="text-muted-foreground">{pl.area}</span>
                  </p>
                  <h3 className="text-lg font-bold">{pl.name}</h3>
                  <p className="text-sm">{pl.blurb}</p>
                  <p className="text-sm text-muted-foreground">
                    About {Math.round(pl.minutes / 30) / 2} h · {ACCESS[pl.access]}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    <Btn variant="outline" onClick={() => (open(pl.id), document.getElementById("out-new")?.scrollIntoView())} disabled={!nameReady(card)}>
                      Plan a visit<span className="sr-only"> to {pl.name}</span>
                    </Btn>
                    {n > 0 && (
                      <span className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-3 text-sm font-bold text-accent-foreground">
                        <Users aria-hidden className="size-4" /> {n} outing{n > 1 ? "s" : ""}
                        <span className="sr-only"> planned to {pl.name}</span>
                      </span>
                    )}
                  </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
