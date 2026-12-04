/** Shared (client + server) definitions for daily feedback and room problem reports. */
/**
 * Anonymous feedback. `day` is a conference day (YYYY-MM-DD) or "overall" for the whole-conference questions.
 * `keyHash` (server only) lets the same device edit its answers without knowing who it is.
 */
export type DayFeedback = {
  id: string;
  day: string;
  rating: number;
  pace: "too-much" | "right" | "too-little";
  liked: string[];
  comment: string;
  at: number;
  updatedAt?: number;
  keyHash?: string;
  /** overall only: how likely to recommend CHI, 0–10 */
  recommend?: number;
  /** overall only: how accessible it felt, 1–5 */
  access?: number;
};
export const OVERALL = "overall";
export const LIKED: Record<string, string> = {
  sessions: "The sessions",
  networking: "Meeting people",
  breaks: "Breaks and pace",
  venue: "The venue",
  access: "Accessibility",
  app: "This app",
};

export type ReportStatus = "open" | "acknowledged" | "resolved";
export type IssueReport = {
  id: string;
  room: string;
  kind: string;
  details: string;
  at: number;
  status: ReportStatus;
  updatedAt: number;
  /** server only: the reporting device (hashed), so it can be told when its report is acknowledged or solved */
  keyHash?: string;
};
/** What the attendee sees about a report of theirs. */
export type MyReport = Pick<IssueReport, "id" | "room" | "kind" | "at" | "status" | "updatedAt">;
export const ISSUE_KINDS: Record<string, string> = {
  crowded: "Too crowded",
  temperature: "Too hot or too cold",
  av: "Audio, video or captions not working",
  access: "Accessibility barrier",
  noise: "Too noisy",
  clean: "Cleanliness",
  safety: "Safety concern",
  other: "Something else",
};
