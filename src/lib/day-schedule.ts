/**
 * A conference day's timetable from the program: its time slots and the breaks between them. The feed has no lunch
 * or coffee entries, so breaks are the gaps between slots (60+ minutes around midday = lunch). Pure: used by
 * "A day at CHI" in the browser and by the server's automatic announcements.
 */
import type { Indexed } from "./programme-index";
import type { Session } from "./types";
import { KIND_LABEL, traits, type Kind } from "./energy";
import { fmtTime, minutes } from "./format";
import type { AutoKind } from "./shared-settings";

export type Block = { st: number; en: number; kind: Kind; title: string; text: string; rest?: "lunch" | "break"; sessions: Session[] };

/** One and several, in plain words. */
const WORDS: Record<Kind, [string, string]> = {
  talks: ["paper session", "paper sessions"],
  keynote: ["plenary or award talk", "plenary and award talks"],
  workshop: ["workshop or course", "workshops and courses"],
  posters: ["poster or demo session", "poster and demo sessions"],
  social: ["meet-up or panel", "meet-ups and panels"],
  other: ["other session", "other sessions"],
  break: ["break", "breaks"],
};
const hourIn = (ms: number, tz: string) => {
  const [h, m] = fmtTime(ms, tz, true).split(":").map(Number);
  return h + m / 60;
};

/** A day's real time slots, with the breaks between them. Talks of under 30 minutes inside a break are left out. */
export function blocksOf(list: Session[], p: Indexed): Block[] {
  const slots = new Map<string, Session[]>();
  for (const s of list) if (!s.x?.cancelled && traits(s, p).kind !== "break" && minutes(s.st, s.en) >= 30) slots.set(`${s.st}-${s.en}`, [...(slots.get(`${s.st}-${s.en}`) ?? []), s]);
  const out: Block[] = [];
  for (const rows of [...slots.values()].sort((a, b) => a[0].st - b[0].st)) {
    const { st, en } = rows[0];
    const n = new Map<Kind, number>();
    rows.forEach((s) => n.set(traits(s, p).kind, (n.get(traits(s, p).kind) ?? 0) + 1));
    const kinds = [...n].sort((a, b) => b[1] - a[1]);
    const prev = out.at(-1);
    const gap = prev ? minutes(prev.en, st) : 0;
    if (prev && gap >= 10) {
      const h = hourIn(prev.en, p.meta.tz);
      const lunch = gap >= 60 && h >= 11 && h < 14.5;
      out.push({ st: prev.en, en: st, kind: "break", title: lunch ? "Lunch" : "Break", text: `${gap} minutes`, rest: lunch ? "lunch" : "break", sessions: [] });
    }
    out.push({
      st,
      en,
      kind: kinds[0][0],
      title: rows.length === 1 ? rows[0].n : WORDS[kinds[0][0]][1].replace(/^./, (c) => c.toUpperCase()),
      text: rows.length === 1 ? KIND_LABEL[kinds[0][0]] : kinds.map(([k, c]) => `${c} ${WORDS[k][c === 1 ? 0 : 1]}`).join(" · ") + (kinds.length > 1 ? "" : " at the same time"),
      sessions: rows,
    });
  }
  return out;
}

/** Sent 30 minutes before the day's first session. */
export const DAY_START_LEAD_MS = 30 * 60000;

export type AutoEvent = { key: string; kind: AutoKind; at: number; text: string };

/** The automatic announcements of one conference day (times in 24-hour format, the app's default). */
export function autoEventsOf(day: string, p: Indexed): AutoEvent[] {
  const blocks = blocksOf(p.sessionsByDay.get(day) ?? [], p);
  // The day starts with its first keynote or its first slot of several parallel sessions, not with a small early
  // event for a few people (e.g. a mentoring breakfast at 07:30)
  const first = blocks.find((b) => !b.rest && (b.kind === "keynote" || b.sessions.length >= 3)) ?? blocks.find((b) => !b.rest);
  if (!first) return [];
  const t = (ms: number) => fmtTime(ms, p.meta.tz, true);
  const n = p.days.indexOf(day) + 1;
  const opener = first.sessions.length === 1 ? first.sessions[0] : undefined;
  const room = opener?.r != null ? p.roomById.get(opener.r)?.n : undefined;
  const opens = opener ? ` with ${opener.n}${room ? ` in ${room}` : ""}` : ` with ${first.sessions.length} parallel sessions`;
  const events: AutoEvent[] = [
    {
      key: `${day}:dayStart`,
      kind: "dayStart",
      at: first.st - DAY_START_LEAD_MS,
      text: `Good morning! Day ${n} of ${p.days.length} at ${p.meta.name} begins at ${t(first.st)}${opens}. Your plan for today is ready in My plan.`,
    },
  ];
  blocks.forEach((b, i) => {
    if (!b.rest || b.st < first.st) return;
    const next = blocks[i + 1];
    const resume = next ? t(next.st) : t(b.en);
    events.push(
      b.rest === "lunch"
        ? { key: `${day}:lunch:${b.st}`, kind: "lunch", at: b.st, text: `It's lunch time. Enjoy your break: sessions resume at ${resume}.` }
        : { key: `${day}:coffee:${b.st}`, kind: "coffee", at: b.st, text: `Coffee break: ${minutes(b.st, b.en)} minutes to recharge. The next sessions start at ${resume}.` }
    );
  });
  return events;
}

/** Every automatic announcement of the conference, in time order. */
export const allAutoEvents = (p: Indexed) => p.days.flatMap((d) => autoEventsOf(d, p)).sort((a, b) => a.at - b.at);
