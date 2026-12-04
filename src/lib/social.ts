/**
 * Shared types and rules for the "Connect" features (browser and server):
 * energy leaderboard, live Q&A, meetups & icebreakers, meeting requests and chats.
 * Attendees have no accounts: each device has a random key (hashed on the server). Names are what people choose to show.
 */
import { ENERGY_BUDGET, type EnergyLevel } from "./energy";

/* ---------------- energy leaderboard ---------------- */
/**
 * Points for what people do, all fixed numbers:
 *  - every session you check in to: 5 points
 *  - pace bonus: +5 for each day whose sessions stay within your daily energy budget (rewards a calm, paced day)
 *  - question 1, icebreaker 1, joining a meetup 2, hosting one 3, an accepted meeting 2
 * (A check-in still records the session's energy cost for you: it is only used to decide the pace bonus.)
 */
export const POINTS = { session: 5, paceBonus: 5, question: 1, icebreaker: 1, meetupJoin: 2, meetupHost: 3, meeting: 2 } as const;
export type ActivityType = "checkin" | "question" | "icebreaker" | "meetup" | "meeting";
export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  checkin: "Sessions attended",
  question: "Questions asked",
  icebreaker: "Icebreakers answered",
  meetup: "Meetups",
  meeting: "Meetings agreed",
};
export type LeaderRow = { rank: number; name: string; points: number; me: boolean; paced: number; top: ActivityType | null };
/** One conference day of a score: what was done and what it earned. */
export type DayScore = { day: string; sessions: number; energy: number; bonus: number; connect: number; total: number };
export type LeaderBoard = {
  /** what the rows cover: a conference day (YYYY-MM-DD) or "all" */
  scope: string;
  rows: LeaderRow[];
  me: null | { joined: boolean; name: string; rank: number | null; points: number; budget: number; days: DayScore[]; other: number; byType: Partial<Record<ActivityType, number>>; paced: number; checkedIn: number[] };
  players: number;
  preview: boolean; // outside the conference dates: check-in is open any time so people can try it
};

/* ---------------- live Q&A ---------------- */
/** s: the session it was asked in */
export type QaQuestion = { id: string; s: number; text: string; name: string; votes: number; voted: boolean; mine: boolean; answered: boolean; at: number };

/* ---------------- meetups & icebreakers ---------------- */
export type MeetupPublic = { id: string; title: string; topic: string; day: string; time: string; place: string; note: string; max: number; host: string; people: string[]; mine: "host" | "joined" | null; at: number };
export type IcebreakerPost = { id: string; promptId: string; text: string; name: string; waves: number; waved: boolean; mine: boolean; at: number };
/** Suggestions for organizers, who choose the question attendees see (or write their own). */
export const ICEBREAKERS: { id: string; text: string }[] = [
  { id: "wish", text: "Which CHI paper do you wish you had written, and why?" },
  { id: "first", text: "What first got you into HCI?" },
  { id: "tool", text: "What’s one research tool or method you can’t live without?" },
  { id: "fail", text: "Share a study that went wrong and what it taught you." },
  { id: "outside", text: "What’s something outside HCI that shapes how you design?" },
  { id: "next", text: "What question are you hoping to answer next year?" },
  { id: "local", text: "Best thing you’ve discovered in the host city so far?" },
];
/* ---------------- meeting requests ---------------- */
export type MeetKind = "collaboration" | "internship" | "job" | "mentoring" | "other";
export const MEET_KINDS: { id: MeetKind; label: string; hint: string }[] = [
  { id: "collaboration", label: "Research collaboration", hint: "Work on a project or paper together" },
  { id: "internship", label: "Internship", hint: "Offering or looking for an internship" },
  { id: "job", label: "Job", hint: "Hiring, or looking for a position" },
  { id: "mentoring", label: "Mentoring or advice", hint: "Career, PhD or research advice" },
  { id: "other", label: "Something else", hint: "Say what in your message" },
];
export type MeetProfilePublic = { id: string; name: string; line: string; topics: string[]; open: MeetKind[]; mine: boolean };
export type MeetRequestPublic = {
  id: string;
  kind: MeetKind;
  message: string;
  when: string;
  status: "pending" | "accepted" | "declined";
  at: number;
  /** the other person */
  name: string;
  line: string;
  /** what they work on (their interests), sent with the request */
  topics: string[];
  /** how many people they sent this same message to (requests for you only) */
  copies: number;
  /** their "how to reach me", only once the request is accepted */
  contact: string;
};
export type MeetState = { profile: null | { name: string; line: string; topics: string[]; open: MeetKind[]; contact: string }; people: MeetProfilePublic[]; inbox: MeetRequestPublic[]; sent: MeetRequestPublic[] };

/** Energy level → daily limit (same numbers as the plan): a day within it earns the pace bonus. */
export const BUDGET: Record<EnergyLevel, number> = ENERGY_BUDGET;

/* ---------------- chats ---------------- */
/**
 * Three kinds of chat, identified by their thread id:
 *  - "dm:<meeting request id>"  two people, opens when a meeting request is accepted (private; organisers never see it)
 *  - "mu:<meetup id>"           the people in a meetup
 *  - "s:<session id>"           anyone at a session (public, moderated by organisers)
 */
export type ChatKind = "dm" | "meetup" | "session" | "outing" | "organizer";
/** A photo or a voice message. w and h: photo size; secs: length of a voice message. */
/** text: what a voice message says (written by Whisper when it was sent), shown under the player */
export type ChatMediaInfo = { id: string; kind: "image" | "audio"; w?: number; h?: number; secs?: number; text?: string };
/** Whisper's transcript of a voice message, as sent by the device: one tidy line, at most 2,000 characters */
export const cleanTranscript = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 2000) : "");
export const MEDIA_LABEL = { image: "Photo", audio: "Voice message" } as const;
export const VOICE_MAX_SECS = 120;
export type ChatMessage = { id: string; name: string; text: string; media?: ChatMediaInfo; at: number; mine: boolean; /** not in the CHI program */ guest: boolean };
export type ChatThread = { id: string; kind: ChatKind; title: string; subtitle: string; last: { name: string; text: string; at: number } | null; blocked: boolean };
/** Someone's profile, opened from a chat you are both in. */
export type ChatPerson = { name: string; /** who they are in the CHI program, once their email is confirmed */ person: number | null; /** domain of that email; null = not confirmed */ domain: string | null; /** not in the program */ guest: boolean; gender: string; line: string; topics: string[]; connect: string[]; mine: boolean; meetId: string | null };
export type ChatView = { thread: ChatThread; messages: ChatMessage[]; canPost: boolean };
export const CHAT_KIND_LABEL: Record<ChatKind, string> = { dm: "Private chat", meetup: "Meetup chat", session: "Session chat", outing: "Outing group chat", organizer: "Organizing committee" };
