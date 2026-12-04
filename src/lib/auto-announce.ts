/**
 * Automatic announcements: a good-morning message before each conference day, and a notice when lunch and each
 * coffee break start. The timetable comes from the program (lib/day-schedule.ts). Every 30 s the server sends the
 * ones that are due, the same way an organizer announcement is sent: the banner in every open app (shared settings)
 * and a phone notification to every device that turned them on. Each one is sent once (remembered in MongoDB).
 * Organizers turn each kind on or off in Admin → App controls.
 *
 * AUTO_ANNOUNCE_NOW (optional, for demos and tests): an instant with its offset, e.g. 2026-04-14T08:00:00+02:00.
 * The scheduler's clock then starts at that instant and runs on, so a past or future conference can be demonstrated.
 */
import { docStore } from "./db";
import { programme } from "./agent/tools";
import { allAutoEvents } from "./day-schedule";
import { applyChange, readSettings } from "./settings-store";
import { pushToAll } from "./push";
import { ANNOUNCEMENT_MS } from "./shared-settings";

const TICK_MS = 30_000;
/** A due announcement is still sent if the server was down for a moment, but not once it is this old. */
const LATE_MS = 5 * 60000;

const sent = docStore<string[]>("auto-announce-sent");

const fake = Date.parse(process.env.AUTO_ANNOUNCE_NOW ?? "");
const offset = Number.isNaN(fake) ? 0 : fake - Date.now();
/** The scheduler's clock (real time, unless AUTO_ANNOUNCE_NOW moves it for a demo). */
export const autoNow = () => Date.now() + offset;

const TITLE = { dayStart: "Good morning from CHI", lunch: "Lunch time", coffee: "Coffee break" } as const;

export async function tick(now = autoNow()) {
  const settings = await readSettings();
  const due = allAutoEvents(await programme()).filter((e) => settings.autoAnnounce[e.kind] && e.at <= now && now - e.at < LATE_MS);
  if (!due.length) return [];
  const done = new Set((await sent.get()) ?? []);
  const fresh = due.filter((e) => !done.has(e.key));
  for (const e of fresh) {
    // Remember it first: a crash after sending must not send it twice
    done.add(e.key);
    await sent.set([...done].slice(-500));
    const next = await applyChange({ announce: { text: e.text, level: "info", auto: e.kind } });
    const a = next.announcements[0];
    await pushToAll({ title: TITLE[e.kind], body: a.text, tag: a.id, url: "/plan", urgent: false, expires: a.at + ANNOUNCEMENT_MS }).catch(() => undefined);
    console.log(`[auto-announce] ${e.key}: ${e.text}`);
  }
  return fresh;
}

/** Starts the scheduler once per server process (instrumentation.ts). */
export function startAutoAnnounce() {
  const g = globalThis as { __chiAuto?: NodeJS.Timeout };
  if (g.__chiAuto) return;
  const run = () => tick().catch((e) => console.error("[auto-announce]", e instanceof Error ? e.message : e));
  g.__chiAuto = setInterval(run, TICK_MS);
  g.__chiAuto.unref?.();
  setTimeout(run, 5000);
  if (offset) console.log(`[auto-announce] demo clock: ${new Date(autoNow()).toISOString()}`);
}
