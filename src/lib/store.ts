"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { EnergyLevel, Kind } from "./energy";
import type { Access } from "./access";
import { APP_STYLES, DEFAULT_SETTINGS, NO_FEATURES, type AppStyle, type SharedSettings } from "./shared-settings";

export type Prefs = {
  textScale: 1 | 1.15 | 1.3 | 1.5;
  contrast: boolean;
  reduceMotion: boolean;
  spacing: boolean;
  plain: boolean;
  theme: "system" | "light" | "dark";
  clock24: boolean;
  /** dark-mode accent colour (hex) */
  accent?: string;
  /** light-mode background + box colour (hex) */
  surface?: string;
  /** the attendee's own app design (saved on this device); missing = the design the organizers chose */
  appStyle?: AppStyle;
  /** who guides the “Show me around” tour (components/tour-guides.tsx) */
  tourGuide?: "classic" | "buddy" | "pin" | "spark" | "navigator";
};

export type Needs = {
  energy: EnergyLevel;
  avoidCrowds: boolean;
  avoidStanding: boolean;
  /** insert a rest after this many back-to-back sessions */
  breakEvery: 1 | 2 | 3;
  /** session types the attendee wants to attend; missing or empty = all types */
  kinds?: Kind[];
};

export type Gender = "male" | "female" | "unspecified";
export const GENDERS: { id: Gender; label: string }[] = [
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
  { id: "unspecified", label: "Unspecified" },
];
export const asGender = (v: unknown): Gender => (v === "male" || v === "female" ? v : "unspecified");
/** person: the CHI program id of the author or keynote speaker the attendee chose (its name is `name`). */
/** outside: not in the program, uses their own name. verified: the confirmed email's domain for `person` (the server decides; this is a copy). */
export type Card = { name: string; person?: number; outside?: boolean; verified?: { person: number; domain: string }; gender: Gender; line: string; topics: string[]; connect: string[] };

/** Up to this many topics outside their field an attendee wants to discover. */
export const DISCOVER_MAX = 3;

type State = {
  prefs: Prefs;
  needs: Needs;
  interests: string[];
  /** topics outside their interests they'd like to discover (at most DISCOVER_MAX) */
  discover: string[];
  toggleDiscover: (id: string) => void;
  saved: number[];
  onboarded: boolean;
  firstTimer: boolean | null;
  /** the welcome assistant popup has been shown once */
  assistantSeen: boolean;
  /** when the attendee agreed that what they entered is used to personalize the app (null = not yet) */
  consentAt: number | null;
  card: Card;
  /** access needs: on this device only, unless the attendee shares them */
  access: Access;
  setAccess: (a: Partial<Access>) => void;
  setPrefs: (p: Partial<Prefs>) => void;
  setNeeds: (n: Partial<Needs>) => void;
  toggleInterest: (id: string) => void;
  toggleSaved: (id: number) => void;
  setSaved: (ids: number[]) => void;
  setCard: (c: Partial<Card>) => void;
  set: (s: Partial<Pick<State, "onboarded" | "firstTimer" | "interests" | "discover" | "assistantSeen" | "consentAt">>) => void;
  reset: () => void;
};

const initial = {
  prefs: { textScale: 1, contrast: false, reduceMotion: false, spacing: false, plain: false, theme: "system", clock24: true, accent: "#85b8ff", surface: "#fbfaf7" } as Prefs,
  needs: { energy: "medium", avoidCrowds: false, avoidStanding: false, breakEvery: 2 } as Needs,
  interests: [] as string[],
  discover: [] as string[],
  saved: [] as number[],
  onboarded: false,
  firstTimer: null as boolean | null,
  assistantSeen: false,
  consentAt: null as number | null,
  card: { name: "", gender: "unspecified", line: "", topics: [], connect: [] } as Card,
  access: { needs: [], share: false, sent: false } as Access,
};

export const useApp = create<State>()(
  persist(
    (set) => ({
      ...initial,
      setPrefs: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),
      setNeeds: (n) => set((s) => ({ needs: { ...s.needs, ...n } })),
      // Interests are chosen in one place; the profile's topics are always the first five of them
      toggleInterest: (id) =>
        set((s) => {
          const interests = s.interests.includes(id) ? s.interests.filter((x) => x !== id) : [...s.interests, id];
          // A topic can't be both known and new
          return { interests, discover: s.discover.filter((x) => !interests.includes(x)), card: { ...s.card, topics: interests.slice(0, 5) } };
        }),
      toggleDiscover: (id) =>
        set((s) => ({ discover: s.discover.includes(id) ? s.discover.filter((x) => x !== id) : s.discover.length < DISCOVER_MAX && !s.interests.includes(id) ? [...s.discover, id] : s.discover })),
      toggleSaved: (id) => set((s) => ({ saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id] })),
      setSaved: (ids) => set({ saved: ids }),
      setAccess: (a) => set((s) => ({ access: { ...s.access, ...a } })),
      setCard: (c) => set((s) => ({ card: { ...s.card, ...c } })),
      set: (x) => set((s) => (x.interests ? { discover: s.discover.filter((d) => !x.interests!.includes(d)), ...x, card: { ...s.card, topics: x.interests.slice(0, 5) } } : x)),
      reset: () => set(initial),
    }),
    {
      name: "chi-compass",
      version: 8,
      skipHydration: true,
      // v2: dark accent default changed from #ffdf8f to #85b8ff, move people still on the old default
      migrate: (persisted, version) => {
        const s = persisted as { prefs?: Prefs };
        if (version < 2 && s?.prefs && (!s.prefs.accent || s.prefs.accent === "#ffdf8f")) s.prefs.accent = "#85b8ff";
        // v3: light background default changed back from warm cream #fcf5e9 to white
        if (version < 3 && s?.prefs && (!s.prefs.surface || s.prefs.surface === "#fcf5e9")) s.prefs.surface = "#ffffff";
        // v4: light background default changed from white to paper #fbfaf7
        if (version < 4 && s?.prefs && (!s.prefs.surface || s.prefs.surface === "#ffffff")) s.prefs.surface = "#fbfaf7";
        // v5: the free-text pronouns field was replaced by gender (male, female or unspecified)
        const card = (s as { card?: Record<string, unknown> })?.card;
        if (version < 5 && card) {
          delete card.pronouns;
          card.gender = asGender(card.gender);
        }
        // v6: one list of interests; the profile's topics are the first five of them
        const st = s as { interests?: string[]; card?: { topics?: string[] } };
        if (version < 6 && st) {
          if (!st.interests?.length && st.card?.topics?.length) st.interests = [...st.card.topics];
          if (st.card) st.card.topics = (st.interests ?? []).slice(0, 5);
        }
        // v8: topics to discover are CHI topics (v7 briefly had a list of its own)
        const d = s as { discover?: string[] };
        if (version < 8 && d) d.discover = (d.discover ?? []).filter((x) => !x.startsWith("x-"));
        return s as State;
      },
    }
  )
);

export type { CountdownAnim, Announcement } from "./shared-settings";

/* ---------- Organiser settings ----------
 * Shared fields (palettes, layout, countdown, announcements) come from the server for EVERY attendee
 * (see components/settings-sync.tsx); the copy here is a cache so the app still works offline.
 * dismissed (per attendee) and checkedIn (demo) stay on this device. */
type AdminState = SharedSettings & {
  checkedIn: string[];
  dismissed: string[];
  /** When this device first showed each announcement (each one shows for 1 minute, then hides) */
  seenAt: Record<string, number>;
  markSeen: (id: string) => void;
  applyShared: (s: SharedSettings) => void;
  dismiss: (id: string) => void;
  toggleCheckIn: (id: string) => void;
};

export const useAdmin = create<AdminState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      checkedIn: [],
      dismissed: [],
      seenAt: {},
      markSeen: (id) => set((s) => (s.seenAt[id] ? s : { seenAt: { ...s.seenAt, [id]: Date.now() } })),
      applyShared: (shared) =>
        set((s) => (shared.updatedAt >= s.updatedAt ? { appStyle: APP_STYLES.includes(shared.appStyle) ? shared.appStyle : "compass", features: { ...NO_FEATURES, ...(shared.features ?? {}) }, palettesEnabled: shared.palettesEnabled, homeLayout: shared.homeLayout, countdownAnim: shared.countdownAnim, announcements: shared.announcements, autoAnnounce: { ...DEFAULT_SETTINGS.autoAnnounce, ...(shared.autoAnnounce ?? {}) }, updatedAt: shared.updatedAt } : s)),
      dismiss: (id) => set((s) => ({ dismissed: [...s.dismissed, id] })),
      toggleCheckIn: (id) =>
        set((s) => ({ checkedIn: s.checkedIn.includes(id) ? s.checkedIn.filter((x) => x !== id) : [...s.checkedIn, id] })),
    }),
    {
      name: "chi-compass-admin-demo",
      version: 2,
      skipHydration: true,
      // v2: shared settings now come from the server; drop old device-only values so the server's win
      migrate: (persisted) => {
        const s = (persisted ?? {}) as Partial<AdminState>;
        return { checkedIn: s.checkedIn ?? [], dismissed: s.dismissed ?? [], seenAt: s.seenAt ?? {}, ...DEFAULT_SETTINGS } as AdminState;
      },
    }
  )
);

/** The design shown on this device: the attendee's own choice (Settings), otherwise the organizers' default. */
export function useAppStyle(): AppStyle {
  const own = useApp((s) => s.prefs.appStyle);
  const shared = useAdmin((s) => s.appStyle);
  return own && APP_STYLES.includes(own) ? own : APP_STYLES.includes(shared) ? shared : "compass";
}
