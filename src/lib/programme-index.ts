import type { Content, ContentType, Programme, Room, Session, Topic } from "./types";

/** The programme with lookup maps. Pure (no React), so both the browser and server routes (the agent) can use it. */
export type Indexed = Programme & {
  sessionById: Map<number, Session>;
  contentById: Map<number, Content>;
  roomById: Map<number, Room>;
  typeById: Map<number, ContentType>;
  topicById: Map<string, Topic>;
  days: string[];
  sessionsByDay: Map<string, Session[]>;
  dayOf: (ms: number) => string;
};

/**
 * The CHI feed gives wall-clock times as if they were UTC (08:30 in Barcelona is stored as 08:30 UTC). Read as real
 * instants they come out hours late, so they are moved to the true instant here, the one place everything loads from.
 * Checked against the official CHI 2026 schedule: plenary 08:30, papers 11:15, lunch 12:45.
 */
function trueTimes(p: Programme): Programme {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: p.meta.tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const offset = (ms: number) => {
    const v = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - ms;
  };
  const memo = new Map<number, number>();
  const fix = (ms: number) => {
    let t = memo.get(ms);
    if (t === undefined) memo.set(ms, (t = ms - offset(ms - offset(ms))));
    return t;
  };
  return { ...p, meta: { ...p.meta, start: p.meta.start && fix(p.meta.start), end: p.meta.end && fix(p.meta.end) }, sessions: p.sessions.map((s) => ({ ...s, st: fix(s.st), en: fix(s.en) })) };
}

export function index(raw: Programme): Indexed {
  const p = trueTimes(raw);
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: p.meta.tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayOf = (ms: number) => fmt.format(new Date(ms));
  const sessionsByDay = new Map<string, Session[]>();
  for (const s of p.sessions) {
    const d = dayOf(s.st);
    if (!sessionsByDay.has(d)) sessionsByDay.set(d, []);
    sessionsByDay.get(d)!.push(s);
  }
  return {
    ...p,
    sessionById: new Map(p.sessions.map((s) => [s.id, s])),
    contentById: new Map(p.contents.map((c) => [c.id, c])),
    roomById: new Map(p.rooms.map((r) => [r.id, r])),
    typeById: new Map(p.types.map((t) => [t.id, t])),
    topicById: new Map(p.topics.map((t) => [t.id, t])),
    days: [...sessionsByDay.keys()].sort(),
    sessionsByDay,
    dayOf,
  };
}
