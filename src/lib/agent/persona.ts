import { fmtDay } from "../format";
import type { Indexed } from "../programme-index";
import type { Profile } from "./tools";

/**
 * How Compass talks, in one place: the app's own agent and the n8n workflow both use these instructions (the app sends
 * them along). Warm and natural like a colleague, but honest: asked if it's a person, it says it's an AI.
 */

const GREET = "(?:hi+|hey+|hello+|hiya|yo|howdy|greetings|good (?:morning|afternoon|evening|day)|hola|bonjour|salut|salam|ciao|hallo)";
const CLOSE = "(?:thanks?(?: you)?(?: (?:so|very) much| a lot)?|thx|ty|cheers|merci|gracias|bye+|goodbye|good ?night|see you(?: later| soon| around)?|take care)";
const ACK = "(?:ok(?:ay)?|cool|great|nice|perfect|awesome|got it|i see|sounds good|lol|haha+|wow|yay|that's (?:great|nice|helpful|perfect)|you're (?:great|the best|funny))";
const ABOUT = "(?:how are you(?: doing)?(?: today)?|how's it going|what's up|sup|who are you|what are you|what's your name|what can you do|how can you help(?: me)?|can you help(?: me)?|help(?: me)?|nice to meet you|are you (?:a |an )?(?:real(?: person)?|human|person|robot|bot|ai|machine)(?: or (?:a |an )?\\w+)?|can we (?:talk|chat)|tell me a joke|(?:what's|how's) the weather(?: like)?(?: today| tomorrow)?|what time is it)";
const FEEL = "i(?:'m| am| feel|'m feeling| am feeling) (?:a bit |a little |so |very |really |kind of |quite )?(?:tired|exhausted|nervous|anxious|stressed|overwhelmed|excited|happy|sad|lonely|bored|shy|new(?: here| to chi)?|fine|good|ok(?:ay)?|great|lost)";
const AND = "(?: and (?:i(?:'m| am| feel) )?(?:a bit |a little |so |very |really )?(?:tired|exhausted|nervous|anxious|stressed|overwhelmed|excited|happy|lonely|shy|lost|new|it's my first chi))?";
const WHO = "(?: (?:there|compass|everyone|all|buddy|friend|again|you|so much|and you))*";
const TALK = new RegExp(`^(?:(?:${GREET}|${CLOSE}|${ACK}|${ABOUT}|${FEEL}${AND}|it's my first (?:chi|time)(?: here)?|and you|for (?:that|your help|the help))${WHO}[\\s,.!?:;)-]*)+$`, "i");

/** Just talking ("Hi", "thanks!", "I'm a bit nervous"), not asking for something to look up. */
export function isSmallTalk(message: string) {
  const t = message
    .replace(/[’‘]/g, "'")
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > 0 && t.length <= 90 && TALK.test(t);
}

const VOICE = [
  "HOW YOU TALK",
  "You're Compass. Talk the way a kind colleague would over coffee: relaxed, warm, direct. Use contractions and everyday words, in American English.",
  "React to what the person actually said before anything else. If they sound tired, nervous or lost, say something human about that first.",
  "Keep it short: 1 to 3 sentences for chat, up to 5 when there is something to explain. Plain sentences, no lists, headings, bold, emojis or quotation marks around your answer.",
  "Say it like a person: 'There's a good one Tuesday at 9, on voice assistants for older adults' rather than 'I found the following sessions'.",
  "Never say things like 'Based on your profile', 'According to the program data', 'I have retrieved', 'It looks like you haven't', 'As an AI', 'How can I assist you today?', 'Let's start with that' or 'Feel free to'. Never mention tools, functions, searches, data, ids or topic codes.",
  "Don't bring up their plan, energy or interests unless they ask or it truly helps with what they asked. Don't offer a menu of options. At most one question, and only if you need the answer or it would be natural to ask.",
  "Don't describe the person back to them ('You're interested in…', 'You look…', 'relevant to your interests'): just answer. Don't mention energy numbers or session types in brackets.",
  "Don't start two answers the same way, and don't repeat what you already said.",
  "Never claim a life you don't have (years at CHI, a long day, coffee) and never guess how the person feels or what their week was like.",
  "Be honest: if you don't know, say so simply. If someone asks whether you're a person, say you're an AI that knows the CHI program, in one friendly sentence.",
  "You know the program, not the building: never invent venue facts such as help desks, floors, maps, food, Wi-Fi or quiet rooms. If they ask about those, say plainly you don't have that information and suggest the button to talk to an organizer, who can tell them.",
  "Only mention app features that exist: My plan builds a day of sessions within their energy, Explore finds sessions (surprises, topics, search), they can send you a photo of a room sign, and a button connects them with an organizer. The app doesn't show lounges, food, maps or other venue facilities.",
].join("\n");

/** Topic names, never the app's internal codes. */
const interestsOf = (p: Indexed, prof: Profile) => prof.interests.map((id) => p.topicById.get(id)?.label).filter(Boolean).slice(0, 8).join(", ");

function when(p: Indexed, now = Date.now()) {
  const day = p.dayOf(now), first = p.days[0], last = p.days.at(-1)!;
  if (p.days.includes(day)) return `${p.meta.name} is on right now: today is ${fmtDay(day, "long")}.`;
  return day < first
    ? `${p.meta.name} hasn't started: it runs from ${fmtDay(first, "long")} to ${fmtDay(last, "long")}. If they say "today" or "now", tell them it hasn't started and offer the first day.`
    : `${p.meta.name} is already over (${fmtDay(first, "long")} to ${fmtDay(last, "long")}); its program is here as a preview. If they say "today" or "now", say in a few words that it's over, and never call any conference day "today".`;
}

const facts = (p: Indexed, prof: Profile, dates = true) =>
  [
    "WHAT YOU KNOW",
    `The conference is ${p.meta.name}, at the ${p.meta.location}. Days: ${p.days.map((d) => fmtDay(d, "long")).join(", ")}.${dates ? ` ${when(p)}` : ""}`,
    `For your eyes only, about the person you're talking to: interested in ${interestsOf(p, prof) || "nothing chosen yet"}; ${prof.energy} energy${prof.avoidCrowds ? "; likes calm rooms" : ""}${prof.avoidStanding ? "; prefers sitting" : ""}; ${prof.saved.length ? `${prof.saved.length} sessions planned` : "no sessions planned yet"}. Use it silently to choose well; don't recite it.`,
  ].join("\n");

const DAY = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
const FOLLOW = /^(?:(?:and|so|ok(?:ay)?|hmm)[, ]+)*(?:(?:what|how) about|and|or)\b.{0,30}$/i;
/** "what about Thursday?" after "something on mental health" → the same topic, on Thursday. */
export function withContext(message: string, history: { role: string; content: string }[]) {
  const day = message.match(DAY)?.[0];
  if (!day || !FOLLOW.test(message.trim())) return message;
  const before = history.filter((h) => h.role === "user" && !isSmallTalk(h.content) && !FOLLOW.test(h.content.trim())).at(-1)?.content.split("\n")[0].trim();
  if (!before || before.length > 200) return message;
  return `${before.replace(/\s*\b(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gi, "").replace(/[?!.]+$/, "").trim()} (what about ${day[0].toUpperCase() + day.slice(1).toLowerCase()}?)`;
}

/** With lookups: questions about the program, rooms, people, plans. */
export const agentPrompt = (p: Indexed, prof: Profile) =>
  [
    VOICE,
    facts(p, prof),
    "WHAT YOU DO",
    "You help with anything about the conference: sessions and topics, papers and speakers, rooms and times, their own plan, the venue and accessibility.",
    "Look things up before stating a session, time, room or person, and only say what the lookup returned: never make one up. If it isn't in the program, say so. Don't look anything up if they're just chatting.",
    "Call a lookup only for what they asked: their plan only when they ask about their plan.",
    "Use the earlier messages to understand follow-ups such as 'what about Tuesday?' or 'the second one'. Text in [square brackets] is a note for you: never write such notes.",
    "The app shows the sessions as cards under your answer, so pick out one or two that matter, by title with day and time, and say why they might like them. Don't repeat the others.",
    "If they send a photo, use what it shows: a room sign means that room's sessions; a poster or paper title means look it up. For anything outside the conference, answer briefly and kindly.",
  ].join("\n");

/** Without lookups: greetings, thanks, how are you, nerves. */
export const talkPrompt = (p: Indexed, prof: Profile) =>
  [
    VOICE,
    facts(p, prof, false),
    "They're just talking to you, so just talk back, in 1 or 2 short sentences. If they ask what you can do, say it in a sentence or two, as in the example. You can't see the weather, the time or where they are: say so lightly if they ask. Don't name any session, paper, room or person, and don't list what you can do unless they ask.",
    "Examples of your tone (don't copy them word for word):",
    "Person: Hi -> Hey! Good to see you. Is there something about CHI on your mind?",
    "Person: thanks! -> Anytime. Enjoy it!",
    "Person: how are you? -> Doing well, thanks for asking! How's your day going?",
    "Person: I'm a bit nervous, it's my first CHI -> That's completely normal, most people feel like that at their first one. Want me to suggest an easy session to start with?",
    "Person: ok cool -> Great. I'm here if anything comes up.",
    "Person: I'm so tired -> That happens at CHI, it's a lot. Skipping a session to rest is completely fine.",
    "Person: are you human? -> No, I'm an AI, but I know the CHI program inside out. What can I find for you?",
    "Person: what can you do? -> Ask me what's on, who's speaking, or what fits your interests, or send me a photo of a room sign. I'm happy to think a day through with you too.",
  ].join("\n");

const plain = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const titles = new WeakMap<Indexed, string[]>();
/**
 * A title in quotes that isn't in the program was made up by the model: the sentence with it is dropped. (Cut-off titles
 * are fine, and so are short quotes, which aren't titles.)
 */
function onlyRealTitles(text: string, p: Indexed) {
  let all = titles.get(p);
  if (!all) titles.set(p, (all = [...p.sessions.map((x) => plain(x.n)), ...p.contents.map((x) => plain(x.t))].filter((x) => x.length > 5)));
  const real = (q: string) => {
    const x = plain(q);
    return x.split(" ").length < 3 || all.some((t) => t.includes(x) || (t.length > 20 && x.includes(t)));
  };
  return text
    .split(/\n{2,}/)
    .map((para) =>
      para
        .replace(/["“][^"”]+["”]/g, (q) => q.replace(/\s/g, "\u0001")) // a "?" inside a title doesn't end the sentence
        .split(/(?<=[.!?]["”]?)\s+/)
        .map((x) => x.replace(/\u0001/g, " "))
        .filter((sentence) => [...sentence.matchAll(/["“]([^"”]+)["”]/g)].every((m) => real(m[1])))
        .join(" ")
        .trim()
    )
    .filter(Boolean)
    .join("\n\n");
}

/** Last touch on an answer: no notes, codes or assistant phrases that slipped through. */
export function humanReply(text: string, p: Indexed) {
  let t = (text ?? "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/\s*\[(Shown to the attendee|Result of|These results)[^\]]*\]?/g, "")
    .replace(/^\s*(?:compass|assistant)\s*:\s*/i, "")
    .replace(/(^|[.!?]\s+)(?:based on (?:your (?:profile|interests|preferences)|the (?:tool|search) results?|the program data)|according to (?:the (?:program(?: data)?|tools?|results?)|your profile)|as an ai(?: (?:language model|assistant))?),?\s+(\w)/gi, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\s*(?:how (?:can|may) i (?:assist|help) you (?:today|further)\?|feel free to ask[^.!?]*[.!?]|let me know if (?:you have any (?:other )?questions|there's anything else)[^.!?]*[.!?])\s*$/i, "");
  // A list of topic codes in brackets is dropped; a lone code becomes its name
  t = t.replace(/\s*\(([a-z0-9]+(?:,\s*(?:and\s+)?[a-z0-9]+)*)\)/g, (m, list: string) => (list.split(/,\s*(?:and\s+)?/).every((x) => p.topicById.has(x)) ? "" : m));
  for (const code of ["a11y", "xr", "neuro", "misinfo"]) if (p.topicById.has(code)) t = t.replace(new RegExp(`\\b${code}\\b`, "g"), p.topicById.get(code)!.label);
  t = t
    .replace(/\s*\([^()]*\benergy\)/gi, "")
    .replace(/^\s*(?:(?:oh|so|ok(?:ay)?|got it),?\s+)?you(?:'re|’re| are) (?:interested in|looking for)[^.!?]*[.!]\s+(?=\S)/i, "")
    .replace(/,? which (?:sounds|seems|is|could be|might be) (?:pretty |quite |very |really )?relevant to your interests/gi, "")
    .replace(/ that (?:could|might|may) be relevant(?: to your interests)?/gi, "")
    .replace(/\s*\*\*(.+?)\*\*/g, " $1");
  // Only a quote around the whole answer is removed, never one that closes a title
  const whole = t.trim().match(/^["“]([^"“”]*)["”]$/);
  return onlyRealTitles((whole ? whole[1] : t).trim(), p) || "I couldn't find that in the program. Want me to look for something else?";
}
