import { randomUUID } from "node:crypto";
import { docStore, serialFor } from "./db";
import { ICEBREAKERS } from "./social";

/** The icebreaker question, chosen by an organizer. Attendees only see and answer this one. */
export type Prompt = { id: string; text: string };
type Stored = { current: (Prompt & { at: number }) | null; /** every question ever shown, newest first, so old answers keep their question */ asked: Prompt[] };
const store = docStore<Stored>("icebreaker");
const read = async (): Promise<Stored> => (await store.get()) ?? { current: null, asked: [] };

export const currentPrompt = async (): Promise<Prompt | null> => {
  const c = (await read()).current;
  return c && { id: c.id, text: c.text };
};
export const promptTexts = async () => new Map([...ICEBREAKERS, ...(await read()).asked].map((x) => [x.id, x.text]));

/** Shows a question (a suggestion or one's own words), or takes it down with null. The same words keep the same answers. */
export const setPrompt = (text: string | null) =>
  serialFor("icebreaker", async () => {
    const s = await read();
    if (!text) await store.set({ ...s, current: null });
    else {
      const known = [...ICEBREAKERS, ...s.asked].find((x) => x.text === text) ?? { id: randomUUID().slice(0, 18), text };
      await store.set({ current: { ...known, at: Date.now() }, asked: [known, ...s.asked.filter((x) => x.id !== known.id)].slice(0, 50) });
    }
  });
