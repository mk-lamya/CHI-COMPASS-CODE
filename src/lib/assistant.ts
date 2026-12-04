/**
 * On-device language understanding for the CHI Compass assistant.
 * Pure keyword/regex parsing, no network, no AI service, nothing leaves the device.
 */
import type { EnergyLevel } from "./energy";

const has = (s: string, re: RegExp) => re.test(s.toLowerCase());

export function parseYesNo(s: string): boolean | null {
  if (has(s, /\b(yes|yeah|yep|first|new|never been|sure|y)\b/)) return true;
  if (has(s, /\b(no|nope|been before|returning|not my first|again|before|veteran)\b/)) return false;
  return null;
}

export function parseEnergy(s: string): EnergyLevel | null {
  if (has(s, /\b(low|little|tired|limited|not much|exhausted|chronic|fatigue|1|one)\b/)) return "low";
  if (has(s, /\b(high|lots|full|energetic|plenty|packed|a lot|3|three)\b/)) return "high";
  if (has(s, /\b(medium|normal|average|moderate|okay|ok|some|2|two|middle)\b/)) return "medium";
  return null;
}

export function parseNeeds(s: string) {
  return {
    avoidCrowds: has(s, /\b(crowd|crowds|crowded|loud|noise|noisy|busy|sensory|quiet)\b/),
    avoidStanding: has(s, /\b(stand|standing|walk|walking|feet|wheelchair|mobility|sit|seated)\b/),
    none: has(s, /\b(no|none|nothing|nope|fine|all good|skip)\b/),
  };
}

export const isDone = (s: string) => has(s, /\b(done|that'?s all|finished|finish|no more|nothing else|next|continue|enough)\b/);

/** Spoken/typed synonyms per topic id (ids match scripts/topics.mjs). */
const TOPIC_WORDS: Record<string, string[]> = {
  a11y: ["accessib", "disab", "blind", "deaf", "assistive", "screen reader"],
  neuro: ["neuro", "autis", "adhd", "dyslex"],
  ai: ["ai", "a i", "llm", "gpt", "machine learning", "artificial", "generative"],
  agents: ["chatbot", "voice", "conversational", "agent", "speech"],
  xr: ["vr", "ar", "xr", "virtual", "augmented", "mixed reality", "immersive", "metaverse"],
  health: ["health", "medical", "wellbeing", "well-being", "patient", "care"],
  mental: ["mental", "stress", "anxiety", "emotion", "wellness"],
  edu: ["educat", "learning", "teach", "student", "school"],
  kids: ["child", "kid", "family", "families", "parent", "teen"],
  aging: ["older", "aging", "ageing", "elderly", "dementia"],
  privacy: ["privacy", "security", "surveillance"],
  social: ["social media", "communit", "online"],
  misinfo: ["misinformation", "trust", "fake news", "disinformation"],
  games: ["game", "gaming", "play"],
  design: ["design", "co-design", "participatory", "speculative"],
  vis: ["visuali", "chart", "data vis", "dashboard"],
  fab: ["fabricat", "making", "maker", "3d print", "craft", "textile"],
  haptics: ["haptic", "touch", "gesture", "interaction technique"],
  wearables: ["wearable", "sensing", "sensor", "smartwatch"],
  robots: ["robot", "hri", "drone"],
  mobility: ["car", "vehicle", "driving", "automotive", "transport"],
  creativity: ["creativ", "art", "music", "sound", "writing"],
  work: ["work", "collaborat", "cscw", "productiv"],
  dev: ["programm", "developer", "coding", "code"],
  sustain: ["sustainab", "climate", "environment", "energy use"],
  justice: ["ethic", "equity", "justice", "fairness", "gender", "queer", "inclusion"],
  global: ["global south", "culture", "cultural", "cross-cultural"],
  methods: ["method", "theory", "research methods"],
};
const TOPIC_RE = Object.fromEntries(
  Object.entries(TOPIC_WORDS).map(([id, words]) => [id, new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "i")])
);

export function parseTopics(s: string, topics: { id: string; label: string }[]) {
  const found = new Set<string>();
  for (const t of topics) {
    if (TOPIC_RE[t.id]?.test(s) || s.toLowerCase().includes(t.label.toLowerCase())) found.add(t.id);
  }
  return [...found];
}

export type Intent =
  | "greet" | "next" | "build" | "surprise" | "bigger" | "smaller" | "dark" | "light"
  | "contrast" | "setup" | "card" | "explore" | "thanks" | "help" | "tour" | "sync"
  | "report" | "feedback" | "outings" | "research" | "directory" | "community" | "unknown";

export function detectIntent(s: string): Intent {
  // Optional features first, so "city tour" or "report a problem" don't fall into other intents
  if (has(s, /\b(report|problem in|issue in|broken|not working|too (hot|cold|loud|crowded|full)|no captions|captions? (are )?not|room is (full|hot|cold))\b/)) return "report";
  if (has(s, /\b(feedback|rate (my|the|this|to)? ?day|how was (my|the) day|review (the|my) day)\b/)) return "feedback";
  if (has(s, /\b(outing|outings|sightsee\w*|city tour|visit the city|explore the city|historic\w*|landmarks?|monuments?|museums?|go visit|sagrada|gaud[ií]|gothic quarter|incline|warhol)\b/)) return "outings";
  if (has(s, /\b(research match|similar (papers|work|research)|papers like|i work on|i('| a)?m working on|my research|my topic is)\b/)) return "research";
  if (has(s, /\b(directory|find (a )?(person|presenter|author|someone)|search (for )?(people|presenters|authors)|from (my|which) (country|university)|by country|by region)\b/)) return "directory";
  if (has(s, /\b(community|network\w*|meet (people|others|someone)|people like me|people (in|from) my (field|area|domain)|who should i (talk|meet)|interest map|meet ?up)\b/)) return "community";
  if (has(s, /\b(sync|another device|other device|my laptop|my phone|transfer|move my plan)\b/)) return "sync";
  if (has(s, /\b(tour|show me around|walk ?through|tutorial|how (do i|to) use)\b/)) return "tour";
  if (has(s, /\b(get started|start over|set ?up|onboard|restart|again from)\b/)) return "setup";
  if (has(s, /\b(what('?s| is) (next|on|coming)|next (session|talk|up)|coming up|where should i (go|be)|my next)\b/)) return "next";
  if (has(s, /\b(build|plan my day|make (me )?a plan|schedule|organi[sz]e my day)\b/)) return "build";
  if (has(s, /\b(surprise|random|something new|outside|bubble|discover)\b/)) return "surprise";
  if (has(s, /\b(bigger|larger|increase|zoom in|enlarge)\b/)) return "bigger";
  if (has(s, /\b(smaller|decrease|zoom out|reduce text)\b/)) return "smaller";
  if (has(s, /\b(high contrast|contrast)\b/)) return "contrast";
  if (has(s, /\b(dark mode|dark theme|night mode|darker)\b/)) return "dark";
  if (has(s, /\b(light mode|light theme|day mode|lighter)\b/)) return "light";
  if (has(s, /\b(card|profile|qr|connect with)\b/)) return "card";
  if (has(s, /\b(explore|browse|topics|search)\b/)) return "explore";
  if (has(s, /\b(thanks|thank you|cheers|great|perfect)\b/)) return "thanks";
  if (has(s, /\b(hi|hello|hey|good morning|good afternoon)\b/)) return "greet";
  if (has(s, /\b(help|what can you do|options|commands)\b/)) return "help";
  return "unknown";
}

/** Best FAQ match by shared meaningful words (≥2), else null. */
export function matchFaq<T extends { q: string; a: string }>(s: string, faqs: T[]): T | null {
  const words = (x: string) => new Set(x.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const w = words(s);
  let best: T | null = null;
  let bestScore = 1;
  for (const f of faqs) {
    const fw = words(f.q + " " + f.a);
    let sc = 0;
    w.forEach((x) => fw.has(x) && sc++);
    if (sc > bestScore) {
      bestScore = sc;
      best = f;
    }
  }
  return best;
}

/** Remove emoji before reading text aloud. */
export const speakable = (s: string) => s.replace(/\p{Extended_Pictographic}/gu, "").replace(/\s+/g, " ").trim();
