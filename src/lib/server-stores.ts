import { jsonStore } from "./json-store";
import type { DayFeedback, IssueReport } from "./issues";
import type { Access, Pace } from "./outings";

/** Server-only stores (anonymous): end-of-day feedback and room problem reports. */
export const feedbackStore = jsonStore<DayFeedback>("feedback.json");
export const reportStore = jsonStore<IssueReport>("reports.json");

/** City outings. Device keys are stored only as hashes; contact details are shown only to members of the group. */
export type OutingMember = { name: string; keyHash: string; contact: string; at: number };
export type OutingStored = { id: string; placeId: string | null; place: string; day: string; time: string; meet: string; note: string; max: number; pace: Pace; access: Access; members: OutingMember[]; createdAt: number };
export const outingStore = jsonStore<OutingStored>("outings.json");
