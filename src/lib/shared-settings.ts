/** Settings the organisers control for EVERY attendee (shared by server and browser). */
export type CountdownAnim = "fade" | "blur" | "bar" | "highlight" | "odometer" | "flip" | "none";
/** Whole-app design chosen by the organisers (type, shapes, colours, cards and navigation layout). */
export type AppStyle = "compass" | "editorial" | "sunrise" | "hearth" | "depth";
export const APP_STYLES: AppStyle[] = ["compass", "editorial", "sunrise", "hearth", "depth"];
/** The designs, as offered to attendees (Settings, saved on their device) and to the chair (the default for everyone). */
export const APP_DESIGNS: { value: AppStyle; label: string; hint: string }[] = [
  { value: "compass", label: "Compass", hint: "Friendly and rounded, soft shadows, top navigation (original)" },
  { value: "editorial", label: "Editorial", hint: "Magazine style: serif headings, paper tones, thin rules, masthead" },
  { value: "sunrise", label: "Sunrise", hint: "Warm peach and terracotta, soft rounded cards, gentle tinted navigation" },
  { value: "hearth", label: "Hearth", hint: "Warm sand and honey, cocoa header band, calm spacious cards" },
  { value: "depth", label: "Depth (3D)", hint: "Raised cards, pressable buttons, frosted glass and a tilted hero, in calm indigo" },
];
/** Optional features: all OFF until an organiser turns them on in App controls. */
export type FeatureId = "community" | "researchMatch" | "directory" | "feedback" | "reportIssue" | "outings" | "leaderboard" | "qa" | "meetups" | "meetings" | "chat";
export const FEATURES: { id: FeatureId; label: string; hint: string }[] = [
  { id: "community", label: "Community", hint: "Attendees can join an opt-in community map and see people who share their interests." },
  { id: "researchMatch", label: "Research match", hint: "Attendees describe their own work and get matching papers, sessions and presenters." },
  { id: "directory", label: "People directory", hint: "Search presenters by name, university, country or region." },
  { id: "feedback", label: "Daily feedback", hint: "Attendees rate each conference day; you see the results under Feedback." },
  { id: "reportIssue", label: "Report a problem", hint: "Attendees can report a problem in a room; you are told at once under Reports." },
  { id: "outings", label: "City outings", hint: "Attendees offer to visit historic places in the host city and others join them; you can remove outings under Outings." },
  { id: "leaderboard", label: "Energy leaderboard", hint: "A board of every attendee’s points for attending sessions and meeting people, also shown on Home. 5 points per session, plus a 5-point bonus for each day within one’s energy budget." },
  { id: "qa", label: "Live Q&A", hint: "Attendees ask questions for a session and upvote others; chairs can project the list. You moderate under Boards." },
  { id: "meetups", label: "Meetups & icebreakers", hint: "Attendees set up small meetups at the venue and answer the icebreaker question you choose under Boards, where you also moderate." },
  { id: "meetings", label: "Meeting requests", hint: "Attendees who opt in can be asked for a meeting (collaboration, internship, mentoring). Contact details are shared only when a request is accepted." },
  { id: "chat", label: "Chats", hint: "Private chats between people whose meeting request was accepted, group chats for meetups and open chats per session. Messages are deleted 7 days after the conference; you moderate session and meetup chats under Boards." },
];
export type Features = Record<FeatureId, boolean>;

export const NO_FEATURES: Features = { community: false, researchMatch: false, directory: false, feedback: false, reportIssue: false, outings: false, leaderboard: false, qa: false, meetups: false, meetings: false, chat: false };

/** Automatic announcements, sent by the server from the program's timetable (auto marks them in the banner). */
export type AutoKind = "dayStart" | "lunch" | "coffee";
export type AutoAnnounce = Record<AutoKind, boolean>;
export const AUTO_KINDS: { id: AutoKind; label: string; hint: string }[] = [
  { id: "dayStart", label: "Start of each day", hint: "A good-morning message 30 minutes before the day's first session, with how the day opens." },
  { id: "lunch", label: "Lunch time", hint: "When lunch starts, with the time sessions resume." },
  { id: "coffee", label: "Coffee breaks", hint: "When each break between sessions starts, with how long it lasts." },
];
export const DEFAULT_AUTO: AutoAnnounce = { dayStart: true, lunch: true, coffee: true };

export type Announcement = { id: string; text: string; level: "info" | "urgent"; at: number; auto?: AutoKind };
/** Announcements disappear from attendees' devices (banner and phone notification) this long after they're sent. */
export const ANNOUNCEMENT_MS = 60_000;

export type SharedSettings = {
  appStyle: AppStyle;
  features: Features;
  palettesEnabled: boolean;
  /** banner = countdown in the banner + tiles, strip = countdown under the banner, none = no countdown (tiles) */
  homeLayout: "banner" | "strip" | "none";
  countdownAnim: CountdownAnim;
  announcements: Announcement[];
  autoAnnounce: AutoAnnounce;
  updatedAt: number;
};

export const DEFAULT_SETTINGS: SharedSettings = {
  appStyle: "compass",
  features: NO_FEATURES,
  palettesEnabled: false,
  homeLayout: "strip",
  countdownAnim: "highlight",
  announcements: [],
  autoAnnounce: DEFAULT_AUTO,
  updatedAt: 0,
};

export const COUNTDOWN_ANIMS: CountdownAnim[] = ["fade", "blur", "bar", "highlight", "odometer", "flip", "none"];

/** A change an organiser asks for (one at a time). */
export type SettingsChange =
  | { appStyle: AppStyle }
  | { feature: FeatureId; enabled: boolean }
  | { palettesEnabled: boolean }
  | { homeLayout: "banner" | "strip" | "none" }
  | { countdownAnim: CountdownAnim }
  | { announce: { text: string; level: "info" | "urgent"; auto?: AutoKind } }
  | { autoAnnounce: Partial<AutoAnnounce> }
  | { removeAnnouncement: string }
  | { clearAnnouncements: true };
