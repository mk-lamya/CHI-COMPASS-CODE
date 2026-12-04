import type { Indexed } from "./programme";

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n");

/** Builds an iCalendar text of sessions. Used by the calendar feed (/api/calendar) that calendar apps subscribe to. */
export function buildIcs(ids: number[], p: Pick<Indexed, "sessionById" | "roomById">, name = "CHI Compass") {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CHI Compass//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`];
  for (const id of ids) {
    const s = p.sessionById.get(id);
    if (!s) continue;
    const room = s.r != null ? p.roomById.get(s.r)?.n ?? "" : "";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@chi-compass`,
      `DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${stamp(s.st)}`,
      `DTEND:${stamp(s.en)}`,
      `SUMMARY:${esc(s.n)}`,
      `LOCATION:${esc(room)}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

