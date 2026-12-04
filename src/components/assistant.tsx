"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Bot, CircleHelp, ClipboardList, Map, MessageCircle, Mic, Send, X,
} from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useAdmin, useApp, type Prefs } from "@/lib/store";
import { autoPlan, serendipity } from "@/lib/recommend";
import { ENERGY_BUDGET } from "@/lib/energy";
import { fmtDay, fmtFullDate, fmtTime } from "@/lib/format";
import { detectIntent, isDone, matchFaq, parseEnergy, parseNeeds, parseTopics, parseYesNo, speakable } from "@/lib/assistant";
import { useTour } from "@/lib/tour";
import { useHydrated } from "./providers";
import { FAQS, FaqList } from "./faq";
import { AgentAnswer, askAgent, tidyReply, useAgentStatus, usePhotoPicker, type AgentResult, type Photo } from "./room-agent";
import { cn } from "@/lib/utils";
import { canRecord, recordUtterance, transcribe, type Capture } from "@/lib/stt-client";

type Action = { label: string; href: string };
type Msg = { id: number; at: number; from: "bot" | "user"; text: string; actions?: Action[]; photo?: string; agent?: AgentResult };
type Step = "firstTimer" | "energy" | "interests" | "needs" | "free";
type View = "home" | "chat" | "voice" | "faq";


/** Starter questions when the AI is available: a mix of what it can do. */
const AGENT_CHIPS = ["What's on right now?", "Who is talking about accessibility?", "What’s in my plan on Tuesday?", "Where is the conference?", "Bigger text"];
/** Things Compass does itself on the device (instant, no AI): everything else is a question for the agent. */
const DEVICE_COMMANDS = new Set(["setup", "sync", "tour", "build", "bigger", "smaller", "dark", "light", "contrast"]);
const FREE_CHIPS = ["What's next?", "Build my day", "Surprise me", "Show me around", "Bigger text", "Help"];
const SCALES: Prefs["textScale"][] = [1, 1.15, 1.3, 1.5];
/** The agent's answer says it couldn't help, or the attendee asks for a person: offer a chat with an organizer. */
const STUCK = /(i (can(no|['’])?t|could(n['’]t| not)|don['’]t|do not|am not able to|wasn['’]t able to) (help|find|answer|see|tell|know)|not sure|no information|isn['’]t in the program|(ask|contact) (an|the) (organi[sz]er|staff|registration|help desk))/i;
const WANTS_HUMAN = /(organi[sz]ers?|human|real person|staff|someone from the team|talk to (someone|a person))/i;
const toOrganizer = (q: string): Action => ({ label: "Talk to an organizer", href: `/help?q=${encodeURIComponent(q.slice(0, 500))}` });
const NO_AUTO_OPEN = ["/start", "/admin", "/card/view", "/sync"];

export function Assistant() {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const ready = useHydrated();
  const { data: p } = useProgramme();
  const onboarded = useApp((s) => s.onboarded);
  const assistantSeen = useApp((s) => s.assistantSeen);

  const [view, setView] = useState<View>("home");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [chips, setChips] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [typing, setTyping] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const step = useRef<Step>("free");
  const voice = useRef(false);
  const rec = useRef<Capture | null>(null);
  const handleRef = useRef<(said: string) => void>(() => {});
  const [transcribing, setTranscribing] = useState(false);
  const nextId = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const canListen = ready && canRecord();
  // The room agent (local model) is offered only while it runs; otherwise this on-device assistant is the fallback
  const agent = useAgentStatus();
  const clock24 = useApp((s) => s.prefs.clock24);
  const agentReady = !!agent?.ok && !!p;
  const photos = usePhotoPicker();
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentStatus, setAgentStatus] = useState("");

  // First visit: welcome popup (once, on the home page, for people who have not set up yet)
  useEffect(() => {
    if (!ready || assistantSeen || onboarded || NO_AUTO_OPEN.some((x) => pathname.startsWith(x))) return;
    const t = setTimeout(() => {
      dialog.current?.showModal();
      useApp.getState().set({ assistantSeen: true });
    }, 700);
    return () => clearTimeout(t);
  }, [ready, assistantSeen, onboarded, pathname]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [msgs, typing, chips]);

  /* ---------------- speech ---------------- */
  /** Stop talking and listening. `discard` throws away what is being recorded (leaving the view); otherwise it is transcribed. */
  const stopVoice = (discard = false) => {
    if (discard) rec.current?.cancel();
    else rec.current?.stop();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  /** Records what the attendee says (it stops by itself when they pause), then Whisper on the app server writes it down. */
  const listen = async () => {
    if (!canRecord() || rec.current) return;
    window.speechSynthesis?.cancel();
    setListening(true);
    try {
      const c = await recordUtterance();
      rec.current = c;
      const blob = await c.done;
      rec.current = null;
      setListening(false);
      if (!blob) return;
      setTranscribing(true);
      const said = await transcribe(blob);
      setTranscribing(false);
      // The latest handle(): this one was captured when the mic was tapped, perhaps before the program had loaded
      if (said) handleRef.current(said);
      else say("Sorry, I didn't catch that. Could you say it again, or type it?");
    } catch (e) {
      rec.current = null;
      setListening(false);
      setTranscribing(false);
      const denied = (e as Error).name === "NotAllowedError";
      say(denied ? "I can't use the microphone: it's blocked for this site. Allow it in your browser, or type your message." : (e as Error).message || "Voice input isn't available right now. Type your message instead.");
    }
  };

  const speak = (t: string) => {
    if (!voice.current || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(speakable(t));
    u.lang = "en-US";
    u.rate = 1;
    u.onstart = () => setSpeaking(true);
    u.onerror = () => setSpeaking(false);
    // Hands-free: listen again after the bot finishes speaking
    u.onend = () => {
      setSpeaking(false);
      if (voice.current && canRecord() && dialog.current?.open) void listen();
    };
    window.speechSynthesis.speak(u);
  };

  /* ---------------- conversation ---------------- */
  /** Shows "thinking" dots, then reveals the reply after a delay that grows with its length. Replies queue in order. */
  const say = (t: string, opts: { chips?: string[]; actions?: Action[] } = {}) => {
    const reduce =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
    const delay = reduce ? 250 : Math.min(600 + t.length * 12, 1800);
    setChips([]);
    queue.current = queue.current.then(
      () =>
        new Promise<void>((done) => {
          setTyping(true);
          setTimeout(() => {
            setTyping(false);
            setMsgs((m) => [...m, { id: ++nextId.current, at: Date.now(), from: "bot", text: t, actions: opts.actions }]);
            setChips(opts.chips ?? []);
            speak(t);
            done();
          }, delay);
        })
    );
  };

  // Every topic not picked yet (shown wrapped during setup), then "Done"
  const topicChips = (exclude: string[]) =>
    (p?.topics ?? [])
      .filter((t) => !exclude.includes(t.id))
      .map((t) => t.label)
      .concat("Done");

  const startSetup = (withVoice: boolean) => {
    voice.current = withVoice;
    setView(withVoice ? "voice" : "chat");
    setMsgs([]);
    step.current = "firstTimer";
    say("Hi, I'm Compass! Four quick questions and I'll plan your first day. Is this your first CHI?", {
      chips: ["Yes, first time", "No, I've been before"],
    });
  };

  const startChat = (withVoice: boolean) => {
    voice.current = withVoice;
    setView(withVoice ? "voice" : "chat");
    if (msgs.length === 0 || withVoice) {
      step.current = "free";
      say(
        agentReady
          ? `Hi! Ask me anything about CHI: sessions, speakers, rooms, your plan or the venue.${agent?.vision ? " You can also send a photo, like a room sign or a poster." : ""}`
          : "Hi! Ask me what's next, to build your day, for a surprise session, or to change the display.",
        { chips: agentReady ? AGENT_CHIPS : FREE_CHIPS }
      );
    }
    if (!withVoice) setTimeout(() => input.current?.focus(), 50);
  };

  const nextSession = () => {
    if (!p) return null;
    const saved = useApp.getState().saved.map((id) => p.sessionById.get(id)!).filter(Boolean).sort((a, b) => a.st - b.st);
    return saved[0] ?? null;
  };

  const go = (href: string) => {
    dialog.current?.close();
    if (href === "#tour") useTour.getState().start();
    else router.push(href);
  };

  /** The room agent answers in the same chat: room questions, photos of room signs, and anything Compass can't. */
  const toAgent = async (said: string, photo?: Photo | null) => {
    setChips([]);
    setAgentBusy(true);
    // The conversation so far, with what each answer showed (room, sessions), so follow-ups like
    // "what about Tuesday?" or "the second one" can be understood
    const history = msgs.slice(-10).map((m) => {
      let content = m.agent ? m.agent.reply : m.text || (m.photo ? "(sent a photo)" : "");
      if (m.agent && p) {
        const shown = m.agent.sessions.slice(0, 4).map((id, i) => {
          const x = p.sessionById.get(id);
          return x ? `${i + 1}. ${x.n} (${fmtDay(p.dayOf(x.st))} ${fmtTime(x.st, p.meta.tz, true)}${x.r != null ? `, ${p.roomById.get(x.r)?.n}` : ""})` : "";
        });
        content += `\n[Shown to the attendee${m.agent.room ? ` for ${m.agent.room.name}` : ""}: ${shown.filter(Boolean).join("; ")}]`;
      }
      return { role: (m.from === "user" ? "user" : "assistant") as "user" | "assistant", content };
    });
    try {
      const result = await askAgent({ text: said, photo, history }, setAgentStatus);
      setMsgs((m) => [...m, { id: ++nextId.current, at: Date.now(), from: "bot", text: result.reply, agent: result }]);
      speak(tidyReply(result.reply).join(" ") || "Here's what I found.");
      setChips(FREE_CHIPS);
      if (STUCK.test(result.reply)) say("If that didn't help, a member of the organizing team can.", { chips: FREE_CHIPS, actions: [toOrganizer(said)] });
    } catch (e) {
      say(`Sorry: ${(e as Error).message || "the room agent isn't available right now."} A member of the organizing team can help instead.`, { chips: FREE_CHIPS, actions: [toOrganizer(said)] });
    } finally {
      setAgentBusy(false);
      setAgentStatus("");
    }
  };
  const sendPhoto = (said: string) => {
    const photo = photos.photo;
    if (!photo || agentBusy) return;
    // Only what the attendee wrote: no question is made up for them (a photo on its own is fine)
    setMsgs((m) => [...m, { id: ++nextId.current, at: Date.now(), from: "user", text: said.trim(), photo: photo.url }]);
    setText("");
    photos.clear();
    toAgent(said.trim(), photo);
  };

  /** Looks like a question about the conference rather than an answer to the setup question. */
  const isQuestion = (t: string) =>
    /\?\s*$/.test(t) || /^(what|what's|whats|where|when|which|who|how|why|is there|are there|can|could|do|does|show|find|tell|list|any)\b/i.test(t) || /\b(room|session|sessions|talk|keynote|workshop|paper|speaker|poster|lunch|coffee|venue)\b/i.test(t);
  /** Answers a side question during setup with the agent, then asks the setup question again. */
  const sideQuestion = (said: string, again: () => void) => {
    if (!agentReady || !isQuestion(said)) return false;
    void toAgent(said).then(() => setTimeout(again, 400));
    return true;
  };

  const handle = (raw: string) => {
    const said = raw.trim();
    if (!said || !p) return;
    setMsgs((m) => [...m, { id: ++nextId.current, at: Date.now(), from: "user", text: said }]);
    setText("");
    const app = useApp.getState();
    if (WANTS_HUMAN.test(said)) return say("I'll connect you with a member of the organizing team. Available organizers are asked first.", { actions: [toOrganizer(said)] });

    switch (step.current) {
      case "firstTimer": {
        const v = parseYesNo(said);
        const askFirst = () => say("Now, back to getting you set up: is this your first CHI?", { chips: ["Yes, first time", "No, I've been before"] });
        if (v === null && sideQuestion(said, askFirst)) return;
        if (v === null) return say("Sorry, I didn't catch that. Is this your first CHI? Yes or no?", { chips: ["Yes, first time", "No, I've been before"] });
        app.set({ firstTimer: v });
        step.current = "energy";
        return say(`${v ? "Welcome! I'll keep things gentle." : "Welcome back!"} How much energy do you usually have for a conference day: low, medium or high?`, {
          chips: ["Low", "Medium", "High"],
        });
      }
      case "energy": {
        const e = parseEnergy(said);
        if (!e && sideQuestion(said, () => say("Back to your setup: how much energy do you usually have for a conference day? Low, medium or high?", { chips: ["Low", "Medium", "High"] }))) return;
        if (!e) return say("Low, medium or high?", { chips: ["Low", "Medium", "High"] });
        app.setNeeds({ energy: e });
        step.current = "interests";
        return say(`Got it: ${e} energy, ${ENERGY_BUDGET[e]} a day. Which topics interest you? Name a few, like accessibility, VR or health.`, {
          chips: topicChips(app.interests),
        });
      }
      case "interests": {
        const found = parseTopics(said, p.topics);
        if (found.length) {
          const all = [...new Set([...app.interests, ...found])];
          app.set({ interests: all });
          const names = found.map((id) => p.topicById.get(id)?.label).join(", ");
          if (!isDone(said))
            return say(`Added ${names}. Anything else? Say “done” when you're finished.`, { chips: topicChips(all) });
        }
        if (isDone(said) || found.length) {
          if (!useApp.getState().interests.length) return say("Pick at least one topic first, for example “AI” or “accessibility”.", { chips: topicChips([]) });
          step.current = "needs";
          return say("Last one: should I avoid crowded, loud sessions, or sessions where you stand? Or say “no”.", {
            chips: ["Avoid crowds", "Avoid standing", "Avoid both", "No, all fine"],
          });
        }
        if (sideQuestion(said, () => say("Back to your setup: which topics interest you? Name a few, like accessibility, VR or health.", { chips: topicChips(useApp.getState().interests) }))) return;
        return say("I didn't recognize a topic. Try words like AI, accessibility, VR, health, games or education.", { chips: topicChips(app.interests) });
      }
      case "needs": {
        const n = parseNeeds(said);
        const answered = n.avoidCrowds || n.avoidStanding || /\b(no|none|fine|both|nothing|ok|okay)\b/i.test(said);
        if (!answered && sideQuestion(said, () => say("Back to your setup: should I avoid crowded, loud sessions, or sessions where you stand? Or say “no”.", { chips: ["Avoid crowds", "Avoid standing", "Avoid both", "No, all fine"] }))) return;
        const both = /both/i.test(said);
        app.setNeeds({ avoidCrowds: both || n.avoidCrowds, avoidStanding: both || n.avoidStanding });
        const day = p.days[0];
        const st = useApp.getState();
        const plan = autoPlan(day, st.interests, st.needs, p);
        const keep = st.saved.filter((id) => {
          const s = p.sessionById.get(id);
          return s && p.dayOf(s.st) !== day;
        });
        st.setSaved([...keep, ...plan.ids]);
        st.set({ onboarded: true });
        step.current = "free";
        return say(
          plan.ids.length
            ? `All set! I planned ${plan.ids.length} sessions for ${fmtDay(day, "long")}, using ${plan.used} of ${plan.budget} energy, with rest breaks.`
            : "All set! I couldn't find matching sessions for the first day. Try adding more topics in Settings.",
          { actions: [{ label: "Open my plan", href: "/plan" }, { label: "Show me around", href: "#tour" }], chips: FREE_CHIPS }
        );
      }
    }

    // Free conversation. App commands (text size, theme, setup, tour…) are done right here on the device;
    // every question about the conference goes to the agent when it is running.
    const intent = detectIntent(said);
    if (agentReady && !(intent && DEVICE_COMMANDS.has(intent))) return void toAgent(said);
    switch (intent) {
      case "setup":
        return startSetup(voice.current);
      case "sync":
        return say("You can copy your plan, card and settings to another device with a QR code. No account needed.", {
          actions: [{ label: "Sync devices", href: "/sync" }],
          chips: FREE_CHIPS,
        });
      case "tour":
        return say("Let's go! I'll show you around the app.", { actions: [{ label: "Start the tour", href: "#tour" }], chips: FREE_CHIPS });
      case "next": {
        const s = nextSession();
        if (!s) return say("Nothing planned yet. Want me to build your day?", { chips: ["Build my day", "Help"] });
        const room = s.r != null ? p.roomById.get(s.r)?.n : "";
        return say(`Next: ${s.n}, ${fmtFullDate(s.st, p.meta.tz)} at ${fmtTime(s.st, p.meta.tz, app.prefs.clock24)}${room ? `, in ${room}` : ""}.`, {
          actions: [{ label: "Open my plan", href: "/plan" }],
          chips: FREE_CHIPS,
        });
      }
      case "build": {
        if (!app.interests.length) return startSetup(voice.current);
        const day = p.days[0];
        const plan = autoPlan(day, app.interests, app.needs, p);
        const keep = app.saved.filter((id) => p.dayOf(p.sessionById.get(id)?.st ?? 0) !== day);
        app.setSaved([...keep, ...plan.ids]);
        return say(`Done! ${plan.ids.length} sessions on ${fmtDay(day, "long")}, ${plan.used} of ${plan.budget} energy.`, {
          actions: [{ label: "Open my plan", href: "/plan" }],
          chips: FREE_CHIPS,
        });
      }
      case "surprise": {
        const s = serendipity(app.interests, p, `surprise-${++nextId.current}`, 1)[0];
        if (!s) return say("I couldn't find a surprise right now.", { chips: FREE_CHIPS });
        return say(`Try “${s.n}” on ${fmtFullDate(s.st, p.meta.tz)} at ${fmtTime(s.st, p.meta.tz, app.prefs.clock24)}. It's outside your usual topics.`, {
          actions: [{ label: "More surprises", href: "/explore" }],
          chips: FREE_CHIPS,
        });
      }
      case "bigger":
      case "smaller": {
        const i = SCALES.indexOf(app.prefs.textScale);
        const next = SCALES[Math.max(0, Math.min(SCALES.length - 1, i + (intent === "bigger" ? 1 : -1)))];
        app.setPrefs({ textScale: next });
        return say(`Text size is now ${Math.round(next * 100)}%.`, { chips: ["Bigger text", "Smaller text", "Help"] });
      }
      case "dark":
        app.setPrefs({ theme: "dark" });
        return say("Dark mode on.", { chips: FREE_CHIPS });
      case "light":
        app.setPrefs({ theme: "light" });
        return say("Light mode on.", { chips: FREE_CHIPS });
      case "contrast":
        app.setPrefs({ contrast: !app.prefs.contrast });
        return say(`High contrast ${!app.prefs.contrast ? "on" : "off"}.`, { chips: FREE_CHIPS });
      case "report":
      case "feedback":
      case "outings":
      case "research":
      case "directory":
      case "community": {
        const f = useAdmin.getState().features;
        const info = {
          report: { on: f?.reportIssue, name: "Reporting a problem", text: "Tell me the room and what's wrong on the report page, and the organizers are told right away. It's anonymous.", label: "Report a problem", href: "/report" },
          feedback: { on: f?.feedback, name: "Daily feedback", text: "Rate your day in two minutes, anonymously. The organizers read every answer.", label: "Give feedback", href: "/feedback" },
          outings: { on: f?.outings, name: "City outings", text: "Offer a visit to a historic place, or join other attendees going. Your contact note is only shown to your group.", label: "Open City outings", href: "/outings" },
          research: { on: f?.researchMatch, name: "Research match", text: "Describe what you work on, for example “missing modality in recommender systems”, and I'll find the closest papers and who to talk to.", label: "Open Research match", href: "/community" },
          directory: { on: f?.directory, name: "The people directory", text: "Search presenters by name or university, and filter by country or region.", label: "Open the directory", href: "/community" },
          community: { on: f?.community || f?.researchMatch || f?.directory, name: "Community", text: "See people who share your interests on an interest map, find research like yours, and search the directory.", label: "Open Community", href: "/community" },
        }[intent];
        if (!info.on)
          return say(`${info.name} isn't open yet. The organizers turn it on closer to the conference. Meanwhile, your profile is a good way to connect.`, {
            actions: [{ label: "Open my profile", href: "/card" }],
            chips: FREE_CHIPS,
          });
        return say(info.text, { actions: [{ label: info.label, href: info.href }], chips: FREE_CHIPS });
      }
      case "card":
        return say("Your profile has a QR code people can scan to see your interests and how you like to connect.", {
          actions: [{ label: "Open my profile", href: "/card" }],
          chips: FREE_CHIPS,
        });
      case "explore":
        return say("Explore has surprises, stepping-stone sessions, topics and search.", { actions: [{ label: "Open Explore", href: "/explore" }], chips: FREE_CHIPS });
      case "thanks":
        return say("Happy to help! Enjoy CHI.", { chips: FREE_CHIPS });
      case "greet":
        return say("Hi! What can I do for you?", { chips: FREE_CHIPS });
      case "help": {
        const f = useAdmin.getState().features;
        const extra = [
          (f?.community || f?.researchMatch || f?.directory) && "find people and research like yours",
          f?.outings && "plan a city outing",
          f?.reportIssue && "report a problem in a room",
          f?.feedback && "rate your day",
        ].filter(Boolean);
        return say(`I can: tell you what's next, build your day, suggest a surprise session, open your card${extra.length ? ", " + extra.join(", ") : ""}, show you around, or change the display (bigger text, dark mode, high contrast). I also answer common questions.`, {
          chips: [...FREE_CHIPS.slice(0, 4), "Is my data private?", "Get started again"],
        });
      }
    }
    const faq = matchFaq(said, FAQS);
    if (faq) return say(faq.a, { chips: FREE_CHIPS });
    // Anything else: let the agent try (it searches the whole programme), or say what Compass can do
    if (agentReady) return void toAgent(said);
    return say("I'm not sure about that one. I'm a simple on-device assistant. Try one of these:", { chips: FREE_CHIPS });
  };
  // Voice input finishes seconds after the tap: it must use the handle() of the latest render
  useEffect(() => {
    handleRef.current = handle;
  });

  /* Voice screen: latest reply, latest thing you said, and what Compass is doing */
  const voiceBot = msgs.findLast((m) => m.from === "bot");
  const voiceYou = msgs.findLast((m) => m.from === "user");
  const voiceState = listening ? "Listening… pause when you're done" : transcribing ? "Writing down what you said…" : typing || agentBusy ? agentStatus || "Thinking…" : speaking ? "Speaking…" : "Tap the microphone and talk";

  /* ---------------- UI ---------------- */
  const open = (v: View = "home") => {
    setView(v);
    dialog.current?.showModal();
    useApp.getState().set({ assistantSeen: true });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => open("home")}
        aria-haspopup="dialog"
        data-tour="assistant-btn"
        aria-label="Ask Compass"
        // Round icon button on phones so it never covers content; full pill on larger screens
        className="group fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 inline-flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition hover:scale-105 md:right-8 md:bottom-8"
      >
        <MessageCircle aria-hidden className="size-6" />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-full mr-3 -translate-y-1/2 rounded-lg bg-foreground px-2.5 py-1 text-sm font-bold whitespace-nowrap text-background opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Ask Compass</span>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="assistant-title"
        onClose={() => stopVoice(true)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto flex max-h-[88vh] w-[min(560px,calc(100%-1.5rem))] flex-col overflow-hidden rounded-3xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-[#17223d]/60 backdrop:backdrop-blur-sm not-open:hidden"
      >
        {/* Header */}
        <div className="flex items-center gap-3 bg-gradient-to-r from-[#1f3360] via-[#294270] to-[#2e4ea2] px-3 py-2.5 text-white sm:px-5 sm:py-3.5">
          {view !== "home" && (
            <button type="button" onClick={() => (stopVoice(true), setView("home"))} aria-label="Back" className="-ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15">
              <ArrowLeft aria-hidden className="size-5" />
            </button>
          )}
          <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f4b32b] text-[#1b2847] shadow-md ring-2 ring-white/30" aria-hidden>
            <Bot className="size-5.5" />
            <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full bg-[#34d399] ring-2 ring-[#294270]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="assistant-title" className="truncate text-lg leading-tight font-bold sm:text-xl">
              {view === "faq" ? "Questions & answers" : "Compass assistant"}
            </h2>
            {view !== "faq" && (
              <p className="truncate text-xs text-white/80 sm:text-sm"><span className="sm:hidden">{agent?.ok ? "Online · ask anything" : "Online · on your device"}</span>
                <span className="hidden sm:inline">{agent?.ok ? (agent.vision ? "Online · ask anything, or send a photo" : "Online · ask me anything about CHI") : "Online · on your device"}</span>
              </p>
            )}
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close assistant" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15">
            <X aria-hidden className="size-6" />
          </button>
        </div>

        {/* Home: Get started choices */}
        {view === "home" && (
          <div className="space-y-5 overflow-y-auto p-5">
            <div>
              <p className="text-2xl font-bold">
                {onboarded ? "How can I help?" : "Welcome to CHI Compass"}{" "}
                <span aria-hidden className="wave-hand">
                  👋
                </span>
              </p>
              <p className="text-muted-foreground">{onboarded ? "Chat, talk, or browse answers." : "Let's get you started, your way."}</p>
            </div>
            <ul className="grid gap-3">
              <li>
                <button type="button" onClick={() => go("/start")} className="flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left hover:border-primary hover:bg-muted">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#2e4ea2] text-white" aria-hidden>
                    <ClipboardList className="size-6" />
                  </span>
                  <span>
                    <span className="block text-lg font-bold">{onboarded ? "Get started again, step by step" : "Get started step by step"}</span>
                    <span className="block text-sm text-muted-foreground">6 quick visual steps</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => (onboarded ? startChat(false) : startSetup(false))}
                  className="flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left hover:border-primary hover:bg-muted"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#ef7424] text-white" aria-hidden>
                    <MessageCircle className="size-6" />
                  </span>
                  <span>
                    <span className="block text-lg font-bold">{onboarded ? "Chat with me" : "Get started by chatting"}</span>
                    <span className="block text-sm text-muted-foreground">
                      {onboarded && agent?.ok ? (agent.vision ? "Ask anything: type, talk, or send a photo" : "Ask anything about CHI: type or talk") : "Type your answers"}
                    </span>
                  </span>
                </button>
              </li>
              {canListen && (
                <li>
                  <button
                    type="button"
                    onClick={() => (onboarded ? startChat(true) : startSetup(true))}
                    className="flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left hover:border-primary hover:bg-muted"
                  >
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e17cab] text-[#1b2847]" aria-hidden>
                      <Mic className="size-6" />
                    </span>
                    <span>
                      <span className="block text-lg font-bold">{onboarded ? "Talk to me" : "Get started by voice"}</span>
                      <span className="block text-sm text-muted-foreground">Speak and I&apos;ll answer out loud</span>
                    </span>
                  </button>
                </li>
              )}
              <li>
                <button type="button" onClick={() => go("#tour")} className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed p-4 text-left hover:border-primary hover:bg-muted">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#f4b32b] text-[#1b2847]" aria-hidden>
                    <Map className="size-6" />
                  </span>
                  <span>
                    <span className="block text-lg font-bold">Take a quick tour</span>
                    <span className="block text-sm text-muted-foreground">I&apos;ll show you around the app</span>
                  </span>
                </button>
              </li>
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <button type="button" onClick={() => setView("faq")} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-bold text-primary hover:bg-muted">
                <CircleHelp aria-hidden className="size-5" /> Browse FAQ
              </button>
              <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-full px-4 font-medium text-muted-foreground hover:bg-muted">
                Maybe later
              </button>
            </div>
          </div>
        )}

        {/* FAQ */}
        {view === "faq" && (
          <div className="overflow-y-auto p-4">
            <FaqList />
          </div>
        )}

        {/* Voice: one big microphone, no chat box */}
        {view === "voice" && (
              <div className="flex flex-1 flex-col items-center gap-5 overflow-y-auto px-6 py-10 text-center">
                <button
                  type="button"
                  onClick={() => (listening ? stopVoice() : void listen())}
                  aria-pressed={listening}
                  aria-label={listening ? "Stop listening" : "Start talking"}
                  className={cn("voice-orb relative flex size-36 items-center justify-center rounded-full bg-[#294270] text-white shadow-xl", listening && "is-listening", speaking && "is-speaking")}
                >
                  <Mic aria-hidden className="size-14" />
                </button>
                <p role="status" className="text-xl font-bold">
                  {voiceState}
                </p>
                {/* Short caption of the last reply, so nothing is lost if audio is missed */}
                {voiceBot && (
                  <p aria-live="polite" className="max-w-sm text-muted-foreground">
                    <span className="sr-only">Compass says: </span>
                    {voiceBot.agent ? tidyReply(voiceBot.agent.reply).join(" ") : voiceBot.text}
                  </p>
                )}
                {voiceBot?.actions?.map((a) => (
                  <button key={a.href} type="button" onClick={() => go(a.href)} className="flex min-h-11 items-center gap-1 rounded-full bg-[#294270] px-5 font-bold text-white">
                    {a.label} →
                  </button>
                ))}
                {voiceYou && <p className="text-sm text-muted-foreground/80">You said: “{voiceYou.text}”</p>}
                <p className="mt-auto text-xs text-muted-foreground">Voice uses your browser&apos;s speech service.</p>
              </div>
        )}

        {/* Chat */}
        {view === "chat" && (
          <>
            {/* One scrolling area: the conversation, then the suggested replies right under the last message (wrapped, never in a
                scrolling strip of their own). The suggestions sit outside the live region so screen readers don't read every chip. */}
            <div ref={log} tabIndex={0} aria-label="Conversation and suggested replies" className="chat-log min-h-64 flex-1 overflow-y-auto px-3 pt-1 pb-4 sm:px-5">
            <div role="log" aria-live="polite" aria-label="Conversation">
              {msgs.map((m, i) => {
                // Consecutive messages from the same side form a group: one avatar at the top, one time at the bottom
                const first = msgs[i - 1]?.from !== m.from;
                const last = msgs[i + 1]?.from !== m.from;
                const mine = m.from === "user";
                return (
                  <div key={m.id} className={cn("chat-in flex", mine ? "justify-end" : "justify-start", first ? "mt-4" : "mt-1.5")}>
                    <div className={cn("flex min-w-0 flex-col", mine ? "max-w-[85%] items-end" : "max-w-[92%] items-start", m.agent && "w-full max-w-full")}>
                      {m.agent && p ? (
                        <AgentAnswer
                          result={m.agent}
                          p={p}
                          onAdded={(s) => {
                            // Added from the chat: close it and show the session in My plan, on its day
                            dialog.current?.close();
                            router.push(`/plan?day=${p.dayOf(s.st)}&added=${s.id}`);
                          }}
                        />
                      ) : (
                        <div
                          className={cn(
                            "rounded-2xl px-4 py-2.5 leading-relaxed",
                            mine ? "bg-primary text-primary-foreground" : "border bg-card shadow-sm",
                            mine ? (first ? "rounded-tr-md" : "") : first ? "rounded-tl-md" : ""
                          )}
                        >
                          <span className="sr-only">{mine ? "You: " : "Compass: "}</span>
                          {m.photo && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.photo} alt="Your photo" className="mb-2 max-h-44 rounded-xl" />
                          )}
                          {m.text}
                          {m.actions && (
                            <span className="mt-2 flex flex-wrap gap-2">
                              {m.actions.map((a) => (
                                <button
                                  key={a.href}
                                  type="button"
                                  onClick={() => go(a.href)}
                                  className="inline-flex min-h-11 items-center gap-1 rounded-full bg-primary/10 px-4 text-sm font-bold text-primary hover:bg-primary/20"
                                >
                                  {a.label} <ArrowRight aria-hidden className="size-4" />
                                </button>
                              ))}
                            </span>
                          )}
                        </div>
                      )}
                      {last && (
                        <span className="mt-1 px-1 text-[0.7rem] text-muted-foreground">
                          {mine ? "You" : "Compass"} · {new Date(m.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: !clock24 })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {(typing || agentBusy) && (
                <div className="chat-in mt-4 flex">
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border bg-card px-4 py-3.5 shadow-sm" role="status">
                    <span className="sr-only">{agentStatus || "Compass is thinking…"}</span>
                    {[0, 1, 2].map((i) => (
                      <span key={i} aria-hidden className="typing-dot size-2 rounded-full bg-primary/70" style={{ animationDelay: `${i * 0.18}s` }} />
                    ))}
                    {agentBusy && <span aria-hidden className="ml-2 text-sm text-muted-foreground">{agentStatus || "Looking it up…"}</span>}
                  </div>
                </div>
              )}
            </div>
            {chips.length > 0 && !typing && (
              <div role="group" aria-label="Suggested replies" className="chat-in mt-4 flex flex-wrap gap-1.5">
                {chips.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handle(c)}
                    className="min-h-10 rounded-full border bg-background px-3.5 text-sm font-bold text-primary transition hover:border-primary hover:bg-primary/5"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
            </div>
            <div className="border-t bg-card">
            {agentReady && photos.panel}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (photos.photo) sendPhoto(text);
                else handle(text);
              }}
              className="px-3 pt-2 pb-3 sm:px-5"
            >
              {/* One rounded bar: message box + Send; photo and voice buttons below it on phones, inside it on wider screens */}
              <div className="grid grid-cols-[1fr_auto] items-center gap-1 rounded-3xl border-2 bg-background p-1.5 transition focus-within:border-primary has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--focus)] sm:flex sm:rounded-full">
                <label htmlFor="assistant-input" className="sr-only">
                  Message Compass
                </label>
                <input
                  ref={input}
                  id="assistant-input"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={listening ? "Listening… pause when you're done" : transcribing ? "Writing down what you said…" : photos.photo ? "Ask anything about this photo…" : agentReady ? "Ask me anything about CHI…" : "Type a message…"}
                  autoComplete="off"
                  className="min-h-11 min-w-0 flex-1 rounded-full bg-transparent px-3 focus-visible:outline-none sm:order-1"
                />
                <button type="submit" aria-label="Send" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:brightness-110 sm:order-3">
                  <Send aria-hidden className="size-5" />
                </button>
                <div className="col-span-2 flex items-center gap-1 border-t pt-1 empty:hidden sm:order-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-1">
                  {/* Photos are always offered: room signs are read on the app server even when the AI model is down */}
                  {p && photos.buttons}
                  {canListen && (
                    <button
                      type="button"
                      onClick={() => (listening ? stopVoice() : void listen())}
                      aria-pressed={listening}
                      aria-label={listening ? "Stop listening" : "Speak your message"}
                      title="Speak your message"
                      className={cn(
                        "inline-flex size-11 shrink-0 items-center justify-center rounded-full",
                        listening ? "animate-pulse bg-[#d85274] text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Mic aria-hidden className="size-5" />
                    </button>
                  )}
                </div>
              </div>
            </form>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
