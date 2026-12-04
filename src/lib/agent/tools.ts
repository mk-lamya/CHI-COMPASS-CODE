/**
 * CHI Compass agent tools, after InteRecAgent (Huang et al., "Recommender AI Agent"): the language model is the
 * brain, and these tools do the work on the programme. Results go through a "candidate bus" (a list of session ids)
 * so one tool can narrow what another found:
 *   - find_room          match what a room sign says ("112", "Sala M217") to the programme's rooms
 *   - room_sessions      hard conditions: sessions in a room, optionally on a day or after a time
 *   - search_sessions    soft conditions: free-text topic search (BM25 over paper titles and abstracts)
 *   - rank_for_me        rank the candidates for this attendee (interests, energy, session types, clashes)
 *   - session_details    one session in full
 * Everything is pure and runs on public programme data plus the profile the attendee's device sends.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { index, type Indexed } from "../programme-index";
import type { Programme, Room, Session } from "../types";
import { ENERGY_BUDGET, KIND_LABEL, CROWD_LABEL, personalCost, traits, wantsKind, type EnergyLevel, type Kind } from "../energy";
import { matchResearch } from "../match";
import { overlaps, score } from "../recommend";
import { fmtDay, fmtTime } from "../format";

let loaded: Promise<Indexed> | null = null;
export const programme = () =>
  (loaded ??= fs
    .readFile(/*turbopackIgnore: true*/ path.join(process.cwd(), "public", "data", "programme.json"), "utf8")
    .then((t) => index(JSON.parse(t) as Programme)));

/** What the attendee's device shares with the agent: preferences only, no name or contact. */
export type Profile = {
  interests: string[];
  energy: EnergyLevel;
  avoidCrowds: boolean;
  avoidStanding: boolean;
  kinds?: Kind[];
  saved: number[];
  clock24: boolean;
};

export function cleanProfile(x: unknown): Profile {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string").slice(0, 40) : []);
  const nums = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)).slice(0, 300) : []);
  return {
    interests: strs(o.interests),
    energy: o.energy === "low" || o.energy === "high" ? o.energy : "medium",
    avoidCrowds: o.avoidCrowds === true,
    avoidStanding: o.avoidStanding === true,
    kinds: strs(o.kinds) as Kind[],
    saved: nums(o.saved),
    clock24: o.clock24 !== false,
  };
}

/* ---------------- room matching ---------------- */
const norm = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** Keys a sign could show for a room: "P1 - Room 112" → 112; "M2 - Room M211/212" → m211, m212; "Auditorium" → auditorium. */
function roomKeys(r: Room) {
  const keys = new Set<string>();
  const after = r.n.split(/room/i)[1];
  if (after) {
    const parts = after.trim().split("/").map((x) => norm(x.trim()));
    const prefix = parts[0].match(/^[a-z]+/)?.[0] ?? "";
    parts.forEach((x) => keys.add(/^\d/.test(x) ? prefix + x : x));
  } else {
    norm(r.n).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["area", "the", "room"].includes(w)).forEach((w) => keys.add(w));
  }
  return keys;
}

/** approx: only a partial match (e.g. the number matches but the building the attendee named doesn't). */
export type RoomHit = { id: number; name: string; score: number; approx?: boolean };
/** "P1 - Room 112" → "p1" (the building part of a room name), or "" for named rooms. */
const buildingOf = (name: string) => norm(name.split(/\s+-\s+/)[0] ?? "").match(/^[a-z]\d$/)?.[0] ?? "";

/** Rooms whose sign matches the text, best first. Exact codes beat bare numbers ("211" could be P2 211 or M211). */
export function findRoom(text: string, p: Indexed): RoomHit[] {
  const t = norm(text);
  const words = new Set(t.split(/[^a-z0-9]+/).filter(Boolean));
  // "M 217" or "m-217" read as one code
  t.replace(/\b([a-z])\s*[- ]\s*(\d{3})\b/g, (_, a, n) => (words.add(a + n), words.delete(n), ""));
  const hits: RoomHit[] = [];
  const buildings = new Set(p.rooms.map((r) => buildingOf(r.n)).filter(Boolean));
  for (const r of p.rooms) {
    let s = 0;
    for (const k of roomKeys(r)) {
      // Codes win outright; for named rooms each matching word adds up ("Banquet Hall" beats "Entrance Hall")
      if (words.has(k)) s = /\d/.test(k) ? Math.max(s, 10) : s + 4;
      else if (/^[a-z]+\d+$/.test(k) && words.has(k.replace(/^[a-z]+/, ""))) s = Math.max(s, 5);
    }
    if (!s) continue;
    // The attendee named a building (P1, M2…) and this room is in another one: only a partial match
    const b = buildingOf(r.n);
    const named = [...words].filter((w) => /^[a-z]\d$/.test(w) && buildings.has(w));
    const approx = named.length > 0 && !!b && !named.includes(b);
    hits.push({ id: r.id, name: r.n, score: approx ? Math.min(s, 3) : s, ...(approx ? { approx: true } : {}) });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 5);
}

/* ---------------- session summaries ---------------- */
export type Line = { id: number; title: string; when: string; room: string; type: string; energy: number; note?: string };

export function line(s: Session, p: Indexed, prof: Profile, note?: string): Line {
  const tr = traits(s, p);
  return {
    id: s.id,
    title: s.n,
    when: `${fmtDay(p.dayOf(s.st))} ${fmtTime(s.st, p.meta.tz, prof.clock24)}–${fmtTime(s.en, p.meta.tz, prof.clock24)}`,
    room: s.r != null ? p.roomById.get(s.r)?.n ?? "" : "",
    type: KIND_LABEL[tr.kind],
    energy: personalCost(s, p, prof).points,
    ...(note ? { note } : {}),
  };
}

const conferenceNow = (p: Indexed, now = Date.now()) => (p.meta.start && p.meta.end && now >= p.meta.start && now <= p.meta.end + 86400000 ? now : null);

/* ---------------- tools ---------------- */
export type ToolResult = { summary: string; data: unknown; candidates?: number[]; room?: RoomHit };

export function roomSessions(p: Indexed, prof: Profile, args: { room?: string; room_id?: number; day?: string; after?: string }): ToolResult {
  const hit = args.room_id != null ? p.roomById.get(Number(args.room_id)) : undefined;
  const room = hit ? { id: hit.id, name: hit.n, score: 10 } : findRoom(String(args.room ?? ""), p)[0];
  if (!room) return { summary: `No room matches “${args.room}”.`, data: { error: "no such room", rooms: p.rooms.map((r) => r.n) } };
  let list = p.sessions.filter((s) => s.r === room.id && traits(s, p).kind !== "break");
  const day = args.day && p.days.find((d) => d === args.day || norm(fmtDay(d, "long")).includes(norm(args.day!)) || norm(fmtDay(d, "long")).split(/[ ,]/)[0] === norm(args.day!).split(/[ ,]/)[0]);
  if (day) list = list.filter((s) => p.dayOf(s.st) === day);
  const now = conferenceNow(p);
  if (args.after && /^\d{1,2}:\d{2}$/.test(args.after)) list = list.filter((s) => fmtTime(s.st, p.meta.tz, true) >= args.after!.padStart(5, "0"));
  else if (now && !day) list = list.filter((s) => s.en >= now);
  list.sort((a, b) => a.st - b.st);
  const inRoomAtAll = p.sessions.some((x) => x.r === room.id && traits(x, p).kind !== "break");
  // Not sure it's the room they meant, or nothing ever happens there: tell the model plainly, with real alternatives
  let note: string | undefined;
  let alternatives: { room: string; sessions: Line[] } | undefined;
  if (room.approx || !inRoomAtAll) {
    const asked = String(args.room ?? room.name);
    const wanted = (norm(asked).match(/\b([a-z]\d)\b/) ?? [])[1] ?? buildingOf(room.name);
    const askedNum = Number((asked.match(/(\d{3})(?!.*\d{3})/) ?? [])[1] ?? NaN);
    const dist = (n: string) => (Number.isNaN(askedNum) ? 0 : Math.abs(Number((n.match(/(\d{3})/) ?? [])[1] ?? 9999) - askedNum));
    const counts = new Map<number, number>();
    for (const x of p.sessions) if (x.r != null && traits(x, p).kind !== "break") counts.set(x.r, (counts.get(x.r) ?? 0) + 1);
    const nearby = p.rooms
      .filter((r) => counts.has(r.id) && (!wanted || buildingOf(r.n) === wanted))
      // nearest room numbers first (asked for 218 → 2xx before 1xx)
      .sort((a, b) => dist(a.n) - dist(b.n) || a.n.localeCompare(b.n, undefined, { numeric: true }))
      .slice(0, 8)
      .map((r) => r.n);
    // Other rooms the same words could mean (e.g. "211" → P2 - Room 211 or M2 - Room M211/212) that do have sessions
    const others = findRoom(asked, p).filter((h) => h.id !== room.id && counts.has(h.id)).map((h) => h.name);
    note = [
      room.approx
        ? `The room the attendee asked for ("${asked}") does not exist in the CHI program${wanted ? ` (there is no such room in ${wanted.toUpperCase()})` : ""}. ${room.name} only looks similar: it is a different room.`
        : "",
      !inRoomAtAll ? `${room.name} has no sessions in the program.` : "",
      others.length ? `It may mean: ${others.join(", ")} (these have sessions).` : "",
      nearby.length ? `Rooms${wanted ? ` in ${wanted.toUpperCase()}` : ""} that do have sessions: ${nearby.join(", ")}.` : "",
      others.length || nearby.length
        ? "Tell them plainly that this room isn't in the program, suggest they check the number, and offer a few of those rooms. Don't say they meant another room, don't call it invalid, and don't ask for a photo."
        : "Say this plainly; don't call the room invalid or ask for a photo.",
      "Only name sessions listed in 'alternatives' below; never make up session titles.",
    ]
      .filter(Boolean)
      .join(" ");
    // Real sessions for the first suggested room, so the model has facts instead of inventing titles
    const altRoom = p.rooms.find((r) => r.n === (others[0] ?? nearby[0]));
    if (altRoom) {
      const altList = p.sessions.filter((x) => x.r === altRoom.id && traits(x, p).kind !== "break").sort((a, b) => a.st - b.st);
      alternatives = { room: altRoom.n, sessions: altList.slice(0, 4).map((x) => line(x, p, prof)) };
    }
  }
  return {
    summary: room.approx
      ? `No exact match for “${args.room}”; closest is ${room.name} (${list.length} sessions).`
      : `${list.length} session${list.length === 1 ? "" : "s"} in ${room.name}${day ? ` on ${fmtDay(day, "long")}` : ""}.`,
    data: { room: room.name, ...(note ? { note } : {}), ...(alternatives ? { alternatives } : {}), ...(room.approx ? { noSuchRoom: true } : {}), days: p.days.map((d) => fmtDay(d, "long")), sessions: list.slice(0, 12).map((s) => line(s, p, prof)), more: Math.max(0, list.length - 12) },
    candidates: list.map((s) => s.id),
    // Only a room we're sure of gets the room badge in the chat
    ...(room.approx ? {} : { room }),
  };
}

/** Sessions that start in a part of the day ("afternoon"), or run at a time ("14:00"); all of them if `time` says neither. */
function inTime(list: Session[], p: Indexed, time?: unknown) {
  const t = String(time ?? "").trim();
  if (/^\d{1,2}:\d{2}$/.test(t)) {
    const hm = t.padStart(5, "0");
    return { list: list.filter((s) => fmtTime(s.st, p.meta.tz, true) <= hm && fmtTime(s.en, p.meta.tz, true) > hm), label: `at ${hm}` };
  }
  const part = partOf(t);
  if (!part) return { list, label: "" };
  const [from, to] = PART[part];
  return { list: list.filter((s) => fmtTime(s.st, p.meta.tz, true) >= from && fmtTime(s.st, p.meta.tz, true) < to), label: `in the ${part}` };
}

export function searchSessions(p: Indexed, prof: Profile, args: { query?: string; day?: string; time?: string }): ToolResult {
  const q = String(args.query ?? "").slice(0, 200);
  const byContent = new Map<number, number>();
  for (const s of p.sessions) for (const c of s.c) byContent.set(c, s.id);
  const seen = new Map<number, string>();
  for (const m of matchResearch(q, p, 40)) {
    const sid = byContent.get(m.content.id);
    if (sid != null && !seen.has(sid)) seen.set(sid, `paper: ${m.content.t}`);
  }
  // Session titles count too
  const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  for (const s of p.sessions) if (!seen.has(s.id) && words.some((w) => s.n.toLowerCase().includes(w))) seen.set(s.id, "title match");
  let ids = [...seen.keys()];
  const day = args.day && p.days.find((d) => d === args.day || norm(fmtDay(d, "long")).includes(norm(args.day!)) || norm(fmtDay(d, "long")).split(/[ ,]/)[0] === norm(args.day!).split(/[ ,]/)[0]);
  if (day) ids = ids.filter((id) => p.dayOf(p.sessionById.get(id)!.st) === day);
  // "…on Wednesday afternoon": only the sessions starting in that part of the day
  const timed = inTime(ids.map((id) => p.sessionById.get(id)!), p, args.time);
  ids = timed.list.map((s) => s.id);
  return {
    summary: `${ids.length} sessions about “${q}”${day ? ` on ${fmtDay(day, "long")}` : ""}${timed.label ? ` ${timed.label}` : ""}.`,
    data: ids.slice(0, 10).map((id) => line(p.sessionById.get(id)!, p, prof, seen.get(id))),
    candidates: ids,
  };
}

export function rankForMe(p: Indexed, prof: Profile, ids: number[]): ToolResult {
  const set = new Set(prof.interests);
  const mine = prof.saved.map((id) => p.sessionById.get(id)).filter((s): s is Session => !!s);
  const ranked = ids
    .map((id) => p.sessionById.get(id))
    .filter((s): s is Session => !!s)
    .map((s) => {
      const tr = traits(s, p);
      const clash = mine.find((m) => m.id !== s.id && overlaps(m, s));
      const why = [
        score(s, set, p) > 0 && "matches your interests",
        !wantsKind(prof.kinds, tr.kind) && `${KIND_LABEL[tr.kind].toLowerCase()} is not a type you chose`,
        prof.avoidCrowds && tr.crowd === "busy" && CROWD_LABEL.busy.toLowerCase(),
        prof.avoidStanding && tr.standing && "mostly standing",
        clash && `clashes with “${clash.n}” in your plan`,
        prof.saved.includes(s.id) && "already in your plan",
      ].filter(Boolean) as string[];
      const fit = score(s, set, p) - (wantsKind(prof.kinds, tr.kind) ? 0 : 3) - (clash ? 2 : 0) - personalCost(s, p, prof).points * 0.2;
      return { s, fit, why };
    })
    .sort((a, b) => b.fit - a.fit);
  return {
    summary: `Ranked ${ranked.length} sessions for you.`,
    data: ranked.slice(0, 8).map((r) => line(r.s, p, prof, r.why.join("; ") || undefined)),
    candidates: ranked.map((r) => r.s.id),
  };
}

export function sessionDetails(p: Indexed, prof: Profile, id: number): ToolResult {
  const s = p.sessionById.get(Number(id));
  if (!s) return { summary: "No such session.", data: { error: "unknown session id" } };
  const papers = s.c.slice(0, 6).map((c) => p.contentById.get(c)).filter(Boolean).map((c) => ({ title: c!.t, authors: c!.a.slice(0, 3).map((a) => a.split("|")[0]) }));
  return {
    summary: `Details of “${s.n}”.`,
    data: { ...line(s, p, prof), topics: s.tp.map((t) => p.topicById.get(t)?.label).filter(Boolean), papers, crowd: CROWD_LABEL[traits(s, p).crowd] },
    candidates: [s.id],
  };
}


/** A day from what the model wrote ("Tuesday", "2026-04-14", "tomorrow"…); undefined if it isn't a conference day. */
const dayFrom = (p: Indexed, d?: unknown) => {
  const x = String(d ?? "").trim();
  if (!x) return undefined;
  return p.days.find((k) => k === x || norm(fmtDay(k, "long")).includes(norm(x)) || norm(fmtDay(k, "long")).split(/[ ,]/)[0] === norm(x).split(/[ ,]/)[0]);
};
const todayOrFirst = (p: Indexed) => p.days.find((d) => d === p.dayOf(Date.now())) ?? p.days[0];

/** "in the afternoon": sessions starting from, and before. */
const PART: Record<string, [string, string]> = { morning: ["00:00", "12:00"], afternoon: ["12:00", "17:30"], evening: ["17:30", "24:00"], tonight: ["17:30", "24:00"] };
const partOf = (t: string) => Object.keys(PART).find((k) => new RegExp(`\\b${k}\\b`, "i").test(t));
/** What's on at a day and (optional) time, optionally of one type ("workshops", "posters"…). */
export function sessionsAt(p: Indexed, prof: Profile, args: { day?: string; time?: string; kind?: string }): ToolResult {
  const day = dayFrom(p, args.day) ?? todayOrFirst(p);
  const time = /^\d{1,2}:\d{2}$/.test(String(args.time ?? "")) ? String(args.time).padStart(5, "0") : "";
  const part = time ? undefined : partOf(`${args.time ?? ""} ${args.day ?? ""}`);
  const kindWord = norm(String(args.kind ?? ""));
  let list = (p.sessionsByDay.get(day) ?? []).filter((s) => traits(s, p).kind !== "break");
  if (kindWord) list = list.filter((s) => norm(KIND_LABEL[traits(s, p).kind]).includes(kindWord.replace(/s$/, "")));
  if (time) list = list.filter((s) => fmtTime(s.st, p.meta.tz, true) <= time && fmtTime(s.en, p.meta.tz, true) > time);
  if (part) list = list.filter((s) => fmtTime(s.st, p.meta.tz, true) >= PART[part][0] && fmtTime(s.st, p.meta.tz, true) < PART[part][1]);
  list.sort((a, b) => a.st - b.st);
  return {
    summary: `${list.length} sessions on ${fmtDay(day, "long")}${time ? ` at ${time}` : part ? `, ${part}` : ""}.`,
    data: { day: fmtDay(day, "long"), sessions: list.slice(0, 12).map((s) => line(s, p, prof)), more: Math.max(0, list.length - 12) },
    candidates: list.map((s) => s.id),
  };
}

/** Speakers and authors by name (or university): their papers and the sessions where they present. */
export function findPeople(p: Indexed, prof: Profile, args: { name?: string }): ToolResult {
  const q = norm(String(args.name ?? "")).trim();
  if (q.length < 3) return { summary: "Give at least part of a name.", data: { error: "name too short" } };
  const sessionOf = new Map<number, number>();
  for (const s of p.sessions) for (const c of s.c) sessionOf.set(c, s.id);
  const people = new Map<string, { name: string; affiliation: string; papers: { title: string; session?: Line }[] }>();
  for (const c of p.contents) {
    for (const a of c.a) {
      const [name, affiliation = ""] = a.split("|");
      if (!norm(name).includes(q) && !norm(affiliation).includes(q)) continue;
      const key = name + "|" + affiliation;
      const person = people.get(key) ?? { name, affiliation, papers: [] };
      const sid = sessionOf.get(c.id);
      person.papers.push({ title: c.t, session: sid != null ? line(p.sessionById.get(sid)!, p, prof) : undefined });
      people.set(key, person);
      if (people.size >= 8) break;
    }
    if (people.size >= 8) break;
  }
  const found = [...people.values()];
  const ids = [...new Set(found.flatMap((x) => x.papers.map((pp) => pp.session?.id).filter((n): n is number => n != null)))];
  return { summary: `${found.length} people matching “${args.name}”.`, data: found.map((x) => ({ ...x, papers: x.papers.slice(0, 4) })), candidates: ids };
}

/** The attendee's own plan, for one day or all days, with the energy used and their budget. */
export function myPlan(p: Indexed, prof: Profile, args: { day?: string }): ToolResult {
  const day = dayFrom(p, args.day);
  const mine = prof.saved
    .map((id) => p.sessionById.get(id))
    .filter((s): s is Session => !!s && (!day || p.dayOf(s.st) === day))
    .sort((a, b) => a.st - b.st);
  const budget = ENERGY_BUDGET[prof.energy];
  const used = mine.reduce((n, s) => n + personalCost(s, p, prof).points, 0);
  return {
    summary: mine.length ? `${mine.length} sessions in your plan${day ? ` on ${fmtDay(day, "long")}` : ""}.` : "Nothing planned yet.",
    data: { day: day ? fmtDay(day, "long") : "all days", sessions: mine.slice(0, 15).map((s) => line(s, p, prof)), energy: day ? { used, budgetPerDay: budget } : { budgetPerDay: budget } },
    candidates: mine.map((s) => s.id),
  };
}

/** Facts about the conference itself: dates, venue, time zone, size, where to find accessibility information. */
export function conferenceInfo(p: Indexed): ToolResult {
  const topics = Object.entries(
    p.sessions.reduce((acc, s) => (s.tp.forEach((t) => (acc[t] = (acc[t] ?? 0) + 1)), acc), {} as Record<string, number>)
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id]) => p.topicById.get(id)?.label)
    .filter(Boolean);
  return {
    summary: `About ${p.meta.name}.`,
    data: {
      name: p.meta.name,
      venue: p.meta.location,
      days: p.days.map((d) => fmtDay(d, "long")),
      timeZone: p.meta.tz,
      sessions: p.sessions.length,
      papers: p.contents.length,
      rooms: p.rooms.length,
      biggestTopics: topics,
      accessibilityFaq: p.meta.a11yFaq ?? null,
      inTheApp: "My plan builds a day within your energy; Explore searches the program; Settings has text size, contrast and pace; Ask Compass answers questions and reads room signs.",
    },
  };
}

/** Tool definitions in the format Ollama (and OpenAI-style APIs, and n8n's AI Agent node) understand. */
export const TOOL_DEFS = [
  {
    type: "function",
    function: {
      name: "room_sessions",
      description: "List the sessions held in a room. Use it whenever the attendee names or photographs a room.",
      parameters: {
        type: "object",
        properties: {
          room: { type: "string", description: "Room name or number as written on the sign, e.g. '112' or 'M217' or 'Auditorium'" },
          day: { type: "string", description: "Optional day, e.g. 'Tuesday' or '2026-04-14'" },
          after: { type: "string", description: "Optional start time HH:MM; only sessions starting at or after it" },
        },
        required: ["room"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_sessions",
      description: "Find sessions about a topic, using paper titles and abstracts.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "What the attendee is interested in" },
          day: { type: "string", description: "Optional day, e.g. Wednesday" },
          time: { type: "string", description: "Optional part of the day (morning, afternoon, evening) or a time HH:MM. Give it whenever the attendee mentions one" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "rank_for_me",
      description: "Rank the sessions found so far for this attendee: interests, energy, chosen session types and clashes with their plan.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "session_details",
      description: "Get the topics, papers and authors of one session.",
      parameters: { type: "object", properties: { id: { type: "number", description: "Session id" } }, required: ["id"] },
    },
  },
  {
    type: "function",
    function: {
      name: "sessions_at",
      description: "What is on at a given day and time (\"what's on now\", \"Tuesday at 14:00\", \"workshops on Wednesday\").",
      parameters: {
        type: "object",
        properties: {
          day: { type: "string", description: "Day, e.g. Tuesday. Empty for today" },
          time: { type: "string", description: "Optional time HH:MM" },
          kind: { type: "string", description: "Optional session type, e.g. workshops, keynotes, posters, paper talks" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_people",
      description: "Find speakers or authors by name or university, with their papers and the sessions where they present.",
      parameters: { type: "object", properties: { name: { type: "string", description: "Person's name, or a university" } }, required: ["name"] },
    },
  },
  {
    type: "function",
    function: {
      name: "my_plan",
      description: "The attendee's own plan (saved sessions) for a day or all days, with the energy it uses.",
      parameters: { type: "object", properties: { day: { type: "string", description: "Optional day, e.g. Monday" } } },
    },
  },
  {
    type: "function",
    function: {
      name: "conference_info",
      description: "Facts about the conference: dates, venue, time zone, size, main topics, accessibility information and what the app can do.",
      parameters: { type: "object", properties: {} },
    },
  },
] as const;

/**
 * Runs one tool by name; `bus` holds the current candidates so rank_for_me can work on them. `message` is what the
 * attendee asked: when the model leaves out the day or the part of the day they named ("Wednesday afternoon"),
 * the search keeps to it anyway, so the answer can't drift to other times.
 */
export function runTool(name: string, args: Record<string, unknown>, p: Indexed, prof: Profile, bus: number[], message = ""): ToolResult {
  switch (name) {
    case "room_sessions":
      return roomSessions(p, prof, args as Parameters<typeof roomSessions>[2]);
    case "search_sessions": {
      const a = { ...args } as Parameters<typeof searchSessions>[2];
      const said = message.toLowerCase();
      if (!String(a.day ?? "").trim()) a.day = p.days.find((d) => said.includes(fmtDay(d, "long").split(/[ ,]/)[0].toLowerCase()));
      if (!String(a.time ?? "").trim()) a.time = partOf(message);
      return searchSessions(p, prof, a);
    }
    case "rank_for_me": {
      // ids may come as an array, a JSON string or "1, 2, 3" (n8n's $fromAI passes what the model wrote)
      const ids = Array.isArray(args.ids) ? args.ids : typeof args.ids === "string" ? (args.ids.match(/\d+/g) ?? []) : null;
      if (ids) return rankForMe(p, prof, ids.map(Number).filter(Number.isInteger));
      if (!bus.length) return { summary: "Nothing to rank yet.", data: { error: "No sessions found yet. Call room_sessions or search_sessions first, then rank_for_me." } };
      return rankForMe(p, prof, bus);
    }
    case "sessions_at":
      return sessionsAt(p, prof, args as Parameters<typeof sessionsAt>[2]);
    case "find_people":
      return findPeople(p, prof, args as Parameters<typeof findPeople>[2]);
    case "my_plan":
      return myPlan(p, prof, args as Parameters<typeof myPlan>[2]);
    case "conference_info":
      return conferenceInfo(p);
    case "session_details":
      return sessionDetails(p, prof, Number(args.id));
    default:
      return { summary: `Unknown tool ${name}.`, data: { error: "unknown tool" } };
  }
}

/* ---------------- plan first (shared by the app's agent loop and the n8n workflow) ---------------- */
export type PlannedCall = { name: string; args: Record<string, unknown>; summary: string; data: unknown };
export type Plan = { calls: PlannedCall[]; candidates: number[]; room?: RoomHit; read?: string; note?: string };

const ROOM_WORDS = /\b(room|sala|hall|auditorium|lounge|theatre|theater)\b/i;
const ASKS_FIT = /\b(suit|for me|recommend|best|should i|worth|my interests)\b/i;

/**
 * InteRecAgent's plan-first step, done without the language model because these cases are unambiguous:
 *  - a room sign was read (`read`), or the question names a room → look the room up (with the day, if one is named);
 *  - the question asks what suits the attendee → rank those sessions for them.
 * The model then explains the results and can still call more tools. Small local models plan badly, so this makes
 * the common questions reliable.
 */
/**
 * Tidies text read from a photo: one line, no repeats. Signs often show the same text on several faces or lines,
 * and OCR/vision then returns "Room 119 Room 119 Room 119" → "Room 119".
 */
export function cleanRead(text: string) {
  let t = text.replace(/\s+/g, " ").trim();
  // a phrase repeated back to back (case-insensitive), e.g. "Room 119 Room 119" or "Auditorium / Auditorium"
  for (let i = 0; i < 3; i++) t = t.replace(/(\b.{2,60}?\b)(?:\s*[\/|,·-]?\s*\1\b)+/gi, "$1");
  return t;
}

export function planFirst(p: Indexed, prof: Profile, message: string, rawRead?: string): Plan {
  const read = rawRead != null ? cleanRead(rawRead) : undefined;
  const plan: Plan = { calls: [], candidates: [], read };
  const fromSign = read != null;
  const hit = fromSign ? (/^none$/i.test(read) ? undefined : findRoom(read, p)[0]) : findRoom(message, p)[0];
  if (fromSign && !hit) plan.note = `The attendee sent a photo. The text in it reads: "${read}". It is not a room sign the app knows; it may be a poster, a slide, a badge or a session title, so look it up in the program if that helps answer them.`;
  if (hit && (fromSign || hit.score >= 10 || ROOM_WORDS.test(message))) {
    const day = p.days.find((d) => message.toLowerCase().includes(fmtDay(d, "long").split(/[ ,]/)[0].toLowerCase()));
    const args = { room: hit.name, ...(day ? { day } : {}) };
    const r = hit.approx ? roomSessions(p, prof, { room: fromSign ? read : message, day }) : roomSessions(p, prof, { room_id: hit.id, day });
    plan.calls.push({ name: "room_sessions", args, summary: r.summary, data: r.data });
    plan.candidates = r.candidates ?? [];
    plan.room = r.room;
    if (fromSign) plan.note = `The attendee took a photo of a room sign. It reads "${read}", which is ${hit.name}.`;
  }
  // "something calm (what about Thursday?)": a follow-up the app put together from the conversation → same topic, that day
  const follow = message.match(/^(.+) \(what about (\w+day)\?\)$/i);
  if (!plan.calls.length && follow) {
    const args = { query: follow[1], day: follow[2] };
    const r = searchSessions(p, prof, args);
    plan.calls.push({ name: "search_sessions", args, summary: r.summary, data: r.data });
    plan.candidates = r.candidates ?? [];
  } else if (!plan.calls.length && ASKS_FIT.test(message)) {
    // "what should I go to on Wednesday afternoon": that part of that day, then ranked below
    const day = p.days.find((d) => message.toLowerCase().includes(fmtDay(d, "long").split(/[ ,]/)[0].toLowerCase()));
    if (day) {
      const part = partOf(message);
      const args = { day: fmtDay(day, "long").split(/[ ,]/)[0], ...(part ? { time: part } : {}) };
      const r = sessionsAt(p, prof, args);
      plan.calls.push({ name: "sessions_at", args, summary: r.summary, data: r.data });
      plan.candidates = r.candidates ?? [];
    }
  }
  if (plan.candidates.length && ASKS_FIT.test(message)) {
    const r = rankForMe(p, prof, plan.candidates);
    plan.calls.push({ name: "rank_for_me", args: {}, summary: r.summary, data: r.data });
    plan.candidates = r.candidates ?? plan.candidates;
  }
  return plan;
}
