/** Finding people of the CHI program by name, tolerant of accents, word order, unfinished words and small typos. */
export type Named = { id: number; n: string };
export const normName = (t: string) =>
  t
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ø/g, "o").replace(/ł/g, "l").replace(/đ/g, "d").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/ı/g, "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Is `b` within `max` single-letter edits of `a`? (swapping two neighbors counts as one) */
function close(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let pp: number[] = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      low = Math.min(low, cur[j]);
    }
    if (low > max) return false;
    [pp, prev] = [prev, cur];
  }
  return prev[b.length] <= max;
}

const keys = new WeakMap<readonly Named[], string[]>();
/** The people whose name is closest to what was typed, best first. */
export function searchPeople<T extends Named>(list: readonly T[], query: string, n = 8): T[] {
  const q = normName(query);
  if (q.length < 2) return [];
  let norm = keys.get(list);
  if (!norm) keys.set(list, (norm = list.map((x) => normName(x.n))));
  const qs = q.split(" ");
  const hits: { x: T; score: number }[] = [];
  list.forEach((x, i) => {
    const name = norm[i];
    if (name === q) return void hits.push({ x, score: 100 });
    if (name.startsWith(q)) return void hits.push({ x, score: 80 });
    const words = name.split(" ");
    let score = 0;
    for (const w of qs) {
      if (words.includes(w)) score += 10;
      else if (words.some((y) => y.startsWith(w))) score += 8;
      else if (w.length >= 4 && words.some((y) => close(w, y, w.length >= 7 ? 2 : 1) || (y.length > w.length && close(w, y.slice(0, w.length), 1)))) score += 5;
      else return;
    }
    hits.push({ x, score: score / qs.length + (words[0].startsWith(qs[0]) ? 2 : 0) });
  });
  return hits.sort((a, b) => b.score - a.score || a.x.n.length - b.x.n.length || a.x.n.localeCompare(b.x.n)).slice(0, n).map((h) => h.x);
}

/** People with exactly this name (accents and capitals ignored). More than one when several people share it. */
export function exactPeople<T extends Named>(list: readonly T[], name: string): T[] {
  const q = normName(name);
  if (!q) return [];
  let norm = keys.get(list);
  if (!norm) keys.set(list, (norm = list.map((x) => normName(x.n))));
  return list.filter((_, i) => norm[i] === q);
}
