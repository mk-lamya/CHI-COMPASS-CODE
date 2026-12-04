export function fmtTime(ms: number, tz: string, h24 = true) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: h24 ? "2-digit" : "numeric", minute: "2-digit", hourCycle: h24 ? "h23" : "h12" }).format(new Date(ms));
}

/** dayKey is YYYY-MM-DD in the conference time zone */
export function fmtDay(dayKey: string, style: "short" | "long" = "short") {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: style,
    day: "numeric",
    month: style === "short" ? "short" : "long",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function minutes(a: number, b: number) {
  return Math.round((b - a) / 60000);
}

export function fmtDuration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "Name|Institution" → display strings */
export function authorLine(a: string[], max = 3) {
  const names = a.map((x) => x.split("|")[0]).filter(Boolean);
  if (!names.length) return "";
  return names.length > max ? `${names.slice(0, max).join(", ")} et al.` : names.join(", ");
}

/** e.g. "Monday, April 13, 2026", in the conference time zone */
export function fmtFullDate(ms: number, tz: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(ms));
}
