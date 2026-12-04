import type { Indexed } from "./programme-index";
import type { Content } from "./types";

/**
 * Research match: rank papers by how close they are to what an attendee says they work on
 * ("missing modality in recommender systems"). BM25 over title (weighted x3) and abstract,
 * with light stemming and a few HCI/ML abbreviations expanded. Runs on the device: the text never leaves it.
 */
const STOP = new Set(
  "a an and are as at be been but by can could do does for from had has have how i in into is it its just may me more most my not of on or our out over so some such than that the their them then there these they this those to too under up us use used using via was we were what when where which while who why will with within without would you your study paper work working research approach novel based towards toward also new two one first".split(" ")
);
const EXPAND: Record<string, string> = {
  recsys: "recommender system",
  rec: "recommender",
  recs: "recommendation",
  llm: "large language model",
  llms: "large language model",
  ai: "artificial intelligence",
  ml: "machine learning",
  vr: "virtual reality",
  ar: "augmented reality",
  xr: "extended reality",
  hci: "human computer interaction",
  a11y: "accessibility",
  bci: "brain computer interface",
  nlp: "natural language processing",
};

export function stem(w: string) {
  if (w.length <= 4) return w;
  return w
    .replace(/(ations|ation|ations)$/, "ate")
    .replace(/(ies)$/, "y")
    .replace(/(ings|ing|edly|ed|ers|er|ments|ment|ness|ities|ity|ally|al|ive|s)$/, "")
    .slice(0, 9);
}

export function tokens(text: string) {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .flatMap((w) => (EXPAND[w] ? EXPAND[w].split(" ") : [w]))
    // "multimodal" also counts as "modal", "crossmodal" too, etc.
    .flatMap((w) => {
      const m = w.match(/^(multi|cross|inter|non|semi|co)(.{4,})$/);
      return m ? [w, m[2]] : [w];
    })
    .filter((w) => w.length > 1 && !STOP.has(w));
  return words.map(stem);
}

type Doc = { content: Content; tf: Map<string, number>; len: number; pairs: Set<string> };
type Index = { docs: Doc[]; df: Map<string, number>; avg: number };
const built = new WeakMap<Indexed, Index>();

function build(p: Indexed): Index {
  const cached = built.get(p);
  if (cached) return cached;
  const df = new Map<string, number>();
  const docs = p.contents.map((content) => {
    const words = [...tokens(content.t), ...tokens(content.t), ...tokens(content.t), ...tokens(content.ab)];
    const tf = new Map<string, number>();
    words.forEach((w) => tf.set(w, (tf.get(w) ?? 0) + 1));
    tf.forEach((_, w) => df.set(w, (df.get(w) ?? 0) + 1));
    const flow = [...tokens(content.t), ...tokens(content.ab)];
    const pairs = new Set(flow.slice(1).map((w, i) => flow[i] + " " + w));
    return { content, tf, len: words.length, pairs };
  });
  const idx = { docs, df, avg: docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length) };
  built.set(p, idx);
  return idx;
}

export type Match = { content: Content; score: number; terms: string[] };

/** Top papers for a free-text description of someone's work. */
export function matchResearch(query: string, p: Indexed, n = 12): Match[] {
  const flow = tokens(query);
  const q = [...new Set(flow)];
  if (!q.length) return [];
  const qPairs = flow.slice(1).map((w, i) => flow[i] + " " + w);
  const { docs, df, avg } = build(p);
  const N = docs.length, k1 = 1.4, b = 0.75;
  const out: Match[] = [];
  for (const d of docs) {
    let score = 0;
    const terms: string[] = [];
    for (const w of q) {
      const f = d.tf.get(w);
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avg)));
      terms.push(w);
    }
    if (!terms.length) continue;
    // Phrases from the description ("recommender system") count extra
    const phrases = qPairs.filter((pp) => d.pairs.has(pp)).length;
    // Reward papers that cover more of the description, not just one rare word
    out.push({ content: d.content, score: (score + phrases * 3) * (0.5 + terms.length / q.length), terms });
  }
  return out.sort((a, b2) => b2.score - a.score).slice(0, n);
}

/** Names of the people behind a set of matched papers, best first (from "Name|Institution"). */
export function matchedAuthors(matches: Match[], n = 8) {
  const score = new Map<string, { name: string; inst: string; score: number; papers: number }>();
  for (const m of matches) {
    for (const a of m.content.a) {
      const [name, inst = ""] = a.split("|");
      const r = score.get(name) ?? { name, inst, score: 0, papers: 0 };
      r.score += m.score;
      r.papers += 1;
      score.set(name, r);
    }
  }
  return [...score.values()].sort((a, b) => b.score - a.score).slice(0, n);
}

/** Does a word of the text match one of the matched stems? (for highlighting) */
export const isMatchWord = (word: string, terms: string[]) => {
  const w = word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return w.length > 1 && !STOP.has(w) && terms.includes(stem(w));
};
