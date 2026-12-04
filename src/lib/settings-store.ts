import { randomUUID } from "node:crypto";
import { docStore } from "./db";
import { APP_STYLES, AUTO_KINDS, FEATURES, NO_FEATURES, COUNTDOWN_ANIMS, DEFAULT_AUTO, DEFAULT_SETTINGS, type AutoKind, type SettingsChange, type SharedSettings, type FeatureId } from "./shared-settings";

/**
 * Server-side store for the settings organisers apply to every attendee.
 * Kept as one document ("settings") in the MongoDB "config" collection.
 */
const store = docStore<Partial<SharedSettings>>("settings");

export async function readSettings(): Promise<SharedSettings> {
  const s = { ...DEFAULT_SETTINGS, ...((await store.get()) ?? {}) };
  if (!APP_STYLES.includes(s.appStyle)) s.appStyle = DEFAULT_SETTINGS.appStyle; // e.g. a retired design
  // New features start OFF, and settings of features that no longer exist are dropped
  s.features = Object.fromEntries(FEATURES.map((f) => [f.id, !!s.features?.[f.id]])) as typeof NO_FEATURES;
  s.autoAnnounce = { ...DEFAULT_AUTO, ...(s.autoAnnounce ?? {}) };
  delete (s as { minimal?: unknown }).minimal;
  return s;
}

const write = (s: SharedSettings) => store.set(s);

let queue: Promise<unknown> = Promise.resolve();

export class BadChange extends Error {}

/** Validates and applies one organiser change; returns the new settings. */
export function applyChange(change: SettingsChange) {
  const run = queue.then(async () => {
    const s = await readSettings();
    const c = change as Record<string, unknown>;
    if ("feature" in c) {
      if (!FEATURES.some((f) => f.id === c.feature) || typeof c.enabled !== "boolean") throw new BadChange("Unknown feature.");
      s.features = { ...s.features, [c.feature as string]: c.enabled };
    } else if ("appStyle" in c) {
      if (!APP_STYLES.includes(c.appStyle as SharedSettings["appStyle"])) throw new BadChange("Unknown app design.");
      s.appStyle = c.appStyle as SharedSettings["appStyle"];
    } else if ("palettesEnabled" in c) {
      if (typeof c.palettesEnabled !== "boolean") throw new BadChange("palettesEnabled must be true or false.");
      s.palettesEnabled = c.palettesEnabled;
    } else if ("homeLayout" in c) {
      if (c.homeLayout !== "banner" && c.homeLayout !== "strip" && c.homeLayout !== "none") throw new BadChange("Unknown home layout.");
      s.homeLayout = c.homeLayout;
    } else if ("countdownAnim" in c) {
      if (!COUNTDOWN_ANIMS.includes(c.countdownAnim as SharedSettings["countdownAnim"])) throw new BadChange("Unknown countdown animation.");
      s.countdownAnim = c.countdownAnim as SharedSettings["countdownAnim"];
    } else if ("announce" in c) {
      const a = c.announce as { text?: unknown; level?: unknown };
      const text = typeof a?.text === "string" ? a.text.trim().slice(0, 240) : "";
      if (!text) throw new BadChange("The announcement is empty.");
      const level: "info" | "urgent" = a.level === "urgent" ? "urgent" : "info";
      const auto = AUTO_KINDS.find((k) => k.id === (a as { auto?: unknown }).auto)?.id;
      s.announcements = [{ id: randomUUID(), text, level, at: Date.now(), ...(auto ? { auto } : {}) }, ...s.announcements].slice(0, 50);
    } else if ("autoAnnounce" in c) {
      const v = c.autoAnnounce as Record<string, unknown>;
      if (!v || typeof v !== "object" || !Object.entries(v).every(([k, b]) => AUTO_KINDS.some((x) => x.id === k) && typeof b === "boolean"))
        throw new BadChange("Unknown automatic announcement setting.");
      s.autoAnnounce = { ...s.autoAnnounce, ...(v as Partial<Record<AutoKind, boolean>>) };
    } else if ("removeAnnouncement" in c) {
      s.announcements = s.announcements.filter((x) => x.id !== c.removeAnnouncement);
    } else if ("clearAnnouncements" in c) {
      s.announcements = [];
    } else throw new BadChange("Unknown change.");
    s.updatedAt = Date.now();
    await write(s);
    return s;
  });
  queue = run.catch(() => {});
  return run;
}

/** Is a feature available to attendees right now? */
export async function featureEnabled(f: FeatureId) {
  return !!(await readSettings()).features[f];
}
