import type { Indexed } from "./programme-index";
import type { MeetRequestPublic } from "./social";
import { normName as norm } from "./people-search";

/**
 * "Choose the best for me": ranks the meeting requests someone received by how well they fit that person's work.
 * Worked out on their device, from the request itself only. Names, gender, country and fame are never used, every
 * reason is shown, and nothing is accepted or declined automatically.
 */
export type PickReason = { text: string; good: boolean };
/** fits: something in the request really relates to the receiver's work (a topic, close words or one of their papers). */
export type Pick = { id: string; score: number; fits: boolean; reasons: PickReason[] };
/** What the request is compared with: the receiver's topics (labels), their "ask me about" line, and their CHI papers. */
export type PickMe = { topics: string[]; line: string; papers: { t: string; ab: string }[] };

const STOP = new Set("about after also been before being between both could each from have having here into just like many more most much need other over paper papers research same should some such study than that their them then there these they this those through under using very want were what when where which while with work working would your yours meet meeting talk discuss collaborate collaboration internship mentoring advice student phd professor university really interested interest love great thank thanks please hello dear time conference chi hci human computer interaction design user users results approach based new show findings participants".split(" "));
const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)).map((w) => (w.length > 5 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));

/** How rare each word is in the CHI program: a shared rare word ("haptic") says more than a common one. */
const cache = new WeakMap<Indexed, Map<string, number>>();
function docCounts(p: Indexed) {
  let df = cache.get(p);
  if (!df) {
    df = new Map();
    for (const c of p.contents) for (const w of new Set(words(c.t + " " + c.ab))) df.set(w, (df.get(w) ?? 0) + 1);
    cache.set(p, df);
  }
  return df;
}

export function rankRequests(p: Indexed, me: PickMe, requests: MeetRequestPublic[]): Pick[] {
  const df = docCounts(p), N = p.contents.length;
  const myWords = new Set(words([me.line, ...me.topics, ...me.papers.map((x) => x.t + " " + x.ab)].join(" ")));
  const myTopics = new Map(me.topics.map((t) => [norm(t), t]));
  // Runs of three words of each paper's title, to notice when a request mentions it
  const grams = me.papers.map((x) => {
    const w = norm(x.t).split(/[^a-z0-9]+/).filter(Boolean);
    return { t: x.t, g: w.slice(2).map((_, i) => w.slice(i, i + 3)).filter((g) => g.some((y) => y.length > 3 && !STOP.has(y))).map((g) => ` ${g.join(" ")} `) };
  });
  return requests
    .map((r) => {
      let score = 0;
      const reasons: PickReason[] = [];
      const add = (n: number, text: string) => ((score += n), reasons.push({ text, good: n > 0 }));
      const text = ` ${norm(r.message).replace(/[^a-z0-9]+/g, " ")} `;
      const paper = grams.find((x) => x.g.some((g) => text.includes(g)));
      if (paper) add(4, `Mentions your paper “${paper.t.length > 70 ? paper.t.slice(0, 67) + "…" : paper.t}”`);
      const shared = r.topics.filter((t) => myTopics.has(norm(t)));
      if (shared.length) add(2 * Math.min(3, shared.length), `Works on your ${shared.length > 1 ? "topics" : "topic"}: ${shared.slice(0, 3).join(", ")}`);
      const hits = [...new Set(words(r.message + " " + r.line))]
        .filter((w) => myWords.has(w))
        .map((w) => ({ w, v: Math.log(N / (1 + (df.get(w) ?? 0))) / Math.log(N) }))
        .filter((x) => x.v > 0.25)
        .sort((a, b) => b.v - a.v)
        .slice(0, 5);
      if (hits.length) add(Math.round(hits.reduce((n, x) => n + 2 * x.v, 0) * 10) / 10, `Close to your work: ${hits.slice(0, 4).map((x) => x.w).join(", ")}`);
      const len = r.message.trim().length;
      if (len >= 200) add(2, "Explains in detail what they’d like");
      else if (len >= 90) add(1, "Explains what they’d like");
      else if (len < 40) add(-2, "Very short message");
      if (r.when) add(1, `Suggests a time: ${r.when}`);
      if (r.copies > 1) add(-3, `Same message sent to ${r.copies} people`);
      return { id: r.id, score, fits: score > 0 && !!(paper || shared.length || hits.length), reasons, at: r.at };
    })
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .map(({ id, score, fits, reasons }) => ({ id, score, fits, reasons }));
}
