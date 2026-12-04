"use client";
/**
 * The room agent's parts, used inside Ask Compass's chat: ask the agent (with retry and "still working" tickets),
 * take or upload a photo of a room sign, and show the agent's answer nicely (room, short answer, session cards,
 * how it found them). The agent runs on models chosen by the organisers; nothing is stored.
 */
import { useEffect, useRef, useState } from "react";
import { BookmarkCheck, BookmarkPlus, BookOpen, CalendarClock, CalendarHeart, Camera, ChevronDown, ImageUp, Info, ListOrdered, MapPin, ScanText, Search, Sparkle, Users, X } from "lucide-react";
import type { Indexed } from "@/lib/programme";
import type { Session } from "@/lib/types";
import { useApp } from "@/lib/store";
import { KIND_LABEL, traits } from "@/lib/energy";
import { KIND_STYLE } from "@/lib/kind-style";
import { fmtDay, fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ---------------- is the agent available? ---------------- */
type Status = { ok: boolean; vision: boolean };
let statusPromise: Promise<Status> | null = null;
/** Is the agent (Ollama) running? null while checking. Checked once per page load. */
export function useAgentStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    statusPromise ??= fetch("/api/agent")
      .then((r) => (r.ok ? (r.json() as Promise<Status>) : { ok: false, vision: false }))
      .catch(() => ({ ok: false, vision: false }));
    statusPromise.then(setStatus);
  }, []);
  return status;
}

/* ---------------- asking ---------------- */
export type AgentStep = { tool: string; summary: string };
export type AgentResult = { reply: string; sessions: number[]; steps: AgentStep[]; room?: { id: number; name: string } };
export type Photo = { b64: string; url: string };

/**
 * Sends a question and/or photo to the agent. Retries once if the connection drops or a proxy answers 502/503/504,
 * and follows "still working" tickets (slow answers) so no tunnel or proxy cuts the request.
 */
export async function askAgent(input: { text: string; photo?: Photo | null; history: { role: "user" | "assistant"; content: string }[] }, onStatus: (s: string) => void): Promise<AgentResult> {
  const app = useApp.getState();
  const body = JSON.stringify({
    message: input.text,
    image: input.photo?.b64,
    history: input.history.slice(-8),
    profile: { interests: app.interests, ...app.needs, saved: app.saved, clock24: app.prefs.clock24 },
  });
  const attempt = () => fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  const transient = async (r: Response) => [502, 503, 504].includes(r.status) && !(await r.clone().json().catch(() => ({}))).error;
  let r: Response;
  try {
    r = await attempt();
    if (await transient(r)) throw new TypeError("gateway");
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    onStatus("The connection dropped, trying again…");
    await new Promise((ok) => setTimeout(ok, 4000));
    try {
      r = await attempt();
    } catch {
      throw new Error("I couldn’t reach the app’s server (it may be restarting, or the connection dropped). Try again.");
    }
  }
  for (let tries = 0; r.status === 202 && tries < 200; tries++) {
    const { job } = await r.json();
    onStatus("Still working on it… (a hard-to-read sign can take a while)");
    await new Promise((ok) => setTimeout(ok, 3000));
    r = await fetch(`/api/agent?job=${encodeURIComponent(job)}`, { cache: "no-store" }).catch(() => new Response(JSON.stringify({ pending: true, job }), { status: 202 }));
  }
  onStatus("");
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error ?? `the server answered with an error (${r.status}). Check the app is running, then try again.`);
  return { reply: String(out.reply ?? ""), sessions: out.sessions ?? [], steps: out.steps ?? [], room: out.room };
}

/** Does a typed or spoken message look like a question about a room ("room 112", "what's in M217", "Auditorium")? */
export const looksLikeRoomQuestion = (t: string) => /\b(room|sala|auditori(um|o)|hall|lounge|theatre|theater)\b|\b[mp]\d?\s*[- ]?\d{3}\b|\b\d{3}\b/i.test(t);

/* ---------------- photos ---------------- */
/**
 * Draws an image or video frame at most 640 px wide/high, base64 JPEG without the data: prefix. Room numbers are big,
 * and a small image uploads and reads quickly.
 */
function toJpeg(src: CanvasImageSource, w: number, h: number): Photo {
  const k = Math.min(1, 640 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.85);
  return { b64: url.split(",")[1], url };
}

/**
 * Photo of a room sign: "Take photo" opens a live camera (phone camera or webcam; falls back to the phone's camera
 * app), "Upload" picks an image. Returns the two buttons, the camera panel and the photo ready to send.
 */
export function usePhotoPicker() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [cam, setCam] = useState<"off" | "starting" | "on">("off");
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const shoot = useRef<HTMLInputElement>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCam("off");
  };
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      const img = await createImageBitmap(f);
      setPhoto(toJpeg(img, img.width, img.height));
      setError("");
    } catch {
      setError("I couldn’t open that photo. Try another one.");
    }
  };
  const start = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) return shoot.current?.click();
    setCam("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      stream.current = s;
      setCam("on");
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => {});
        }
      });
    } catch {
      setCam("off");
      setError("The camera isn’t available (no camera, or permission was refused). Upload a photo instead.");
    }
  };
  const capture = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    setPhoto(toJpeg(v, v.videoWidth, v.videoHeight));
    stop();
  };

  // Quiet icon buttons, so they sit nicely inside the chat's message bar
  const btn = "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground";
  const buttons = (
    <>
      <input ref={file} id="agent-photo" type="file" accept="image/*" tabIndex={-1} aria-hidden className="sr-only" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
      <input ref={shoot} type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden className="sr-only" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
      <button type="button" onClick={() => (cam === "off" ? start() : stop())} aria-pressed={cam !== "off"} aria-label="Take a photo of the room sign with the camera" title="Take a photo" className={cn(btn, cam !== "off" && "bg-primary/10 text-primary")}>
        <Camera aria-hidden className="size-5" />
      </button>
      <button type="button" onClick={() => (stop(), file.current?.click())} aria-label="Upload a photo of the room sign" title="Upload a photo" className={btn}>
        <ImageUp aria-hidden className="size-5" />
      </button>
    </>
  );
  const panel = (
    <>
      {cam !== "off" && (
        <div className="space-y-2 border-t p-3">
          <video ref={video} playsInline muted aria-label="Camera preview" className="max-h-56 w-full rounded-lg bg-black object-contain" />
          <p role="status" className="text-sm text-muted-foreground">
            {cam === "starting" ? "Starting the camera…" : "Point the camera at the room sign, then capture."}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={capture} disabled={cam !== "on"} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 font-bold text-primary-foreground disabled:opacity-60">
              <Camera aria-hidden className="size-5" /> Capture
            </button>
            <button type="button" onClick={stop} className="min-h-11 rounded-full border-2 px-4 font-bold hover:bg-muted">
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="border-t px-4 py-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {photo && (
        <div className="flex items-center gap-3 border-t px-4 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="Photo ready to send" className="size-14 rounded-lg object-cover" />
          <span className="flex-1 text-sm">Photo attached. Ask anything about it (what’s on in this room, who presents this poster…), or just send it.</span>
          <button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted">
            <X aria-hidden className="size-5" />
          </button>
        </div>
      )}
    </>
  );
  return { photo, clear: () => setPhoto(null), stop, buttons, panel };
}

/* ---------------- showing an answer ---------------- */
const STEP_UI: Record<string, { label: string; icon: typeof Search }> = {
  read_room_sign: { label: "Read the room sign", icon: ScanText },
  room_sessions: { label: "Looked up the room", icon: MapPin },
  search_sessions: { label: "Searched the program", icon: Search },
  rank_for_me: { label: "Ranked them for you", icon: ListOrdered },
  session_details: { label: "Opened a session", icon: BookOpen },
  sessions_at: { label: "Checked what’s on", icon: CalendarClock },
  find_people: { label: "Looked up people", icon: Users },
  my_plan: { label: "Opened your plan", icon: CalendarHeart },
  conference_info: { label: "Checked the conference details", icon: Info },
};

/**
 * Tidies the model's text: drops lists that repeat the session cards ("Sessions: 1. …"), raw JSON and markdown
 * symbols, and splits it into short paragraphs.
 */
export function tidyReply(text: string) {
  return text
    .replace(/(^|\n)[ \t]*(Sessions|Here are the sessions)\s*:[\s\S]*$/i, "") // only a list that starts its own line
    .replace(/\[\{[\s\S]*?\}\]/g, "")
    .replace(/\s*\[(Shown to the attendee|Result of|These results)[^\]]*\]?/g, "")
    .replace(/^\s*(\d+\.|[*•-])\s+.*\(\w{3},? (?:\d{1,2} \w{3}|\w{3} \d{1,2})[^)]*\)\s*$/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^\s*[*•-]\s+/gm, "• ")
    .split(/\n{2,}/)
    .map((x) => x.trim().replace(/^["“]+|["”]+$/g, "").trim()) // models sometimes wrap the whole answer in quotes
    .filter(Boolean);
}

/** One session in a chat answer: kind colour, time, title, room, and a single Add-to-plan button. */
function ChatSessionRow({ s, p, showRoom, onAdded }: { s: Session; p: Indexed; showRoom: boolean; onAdded?: (s: Session) => void }) {
  const { saved, toggleSaved, prefs } = useApp();
  const on = saved.includes(s.id);
  const kind = traits(s, p).kind;
  const style = KIND_STYLE[kind];
  const room = s.r != null ? p.roomById.get(s.r)?.n : undefined;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span aria-hidden className={cn("w-1 self-stretch rounded-full", style.bar)} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-muted-foreground">
          <style.icon aria-hidden className={cn("size-3.5", style.text)} />
          <span className={cn("mr-1 font-bold", style.text)}>{KIND_LABEL[kind]}</span>
          <span className="tabular-nums">
            {fmtDay(p.dayOf(s.st))} {fmtTime(s.st, p.meta.tz, prefs.clock24)}–{fmtTime(s.en, p.meta.tz, prefs.clock24)}
          </span>
        </span>
        <span className="mt-0.5 line-clamp-2 leading-snug font-bold" title={s.n}>{s.n}</span>
        {showRoom && room && (
          <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin aria-hidden className="size-3.5" /> {room}
          </span>
        )}
      </span>
      <button
        type="button"
        data-ui="btn"
        aria-pressed={on}
        aria-label={`${on ? "In my plan" : "Add to my plan"}: ${s.n}`}
        title={on ? "In my plan" : "Add to my plan"}
        onClick={() => {
          toggleSaved(s.id);
          if (!on) onAdded?.(s);
        }}
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors",
          on ? "border-primary bg-primary text-primary-foreground" : "text-primary hover:border-primary hover:bg-primary/10"
        )}
      >
        {on ? <BookmarkCheck aria-hidden className="size-5" /> : <BookmarkPlus aria-hidden className="size-5" />}
      </button>
    </li>
  );
}

/** The agent's answer, in one card: who/where, the short answer, the sessions as compact rows, how it found them. */
export function AgentAnswer({ result, p, onAdded }: { result: AgentResult; p: Indexed; onAdded?: (s: Session) => void }) {
  const [all, setAll] = useState(false);
  // Safety net: a bulleted "session" that isn't in the programme (a small model made it up) is not shown,
  // nor are bracketed headings like "[Monday 13 April]"
  const known = (t: string) => {
    const x = t.replace(/^•\s*/, "").replace(/\s*\(.*\)\s*$/, "").replace(/^["“]|["”]$/g, "").trim().toLowerCase();
    if (x.length < 4) return true;
    for (const s of p.sessions) if (s.n.toLowerCase().includes(x) || x.includes(s.n.toLowerCase())) return true;
    for (const c of p.contentById.values()) if (c.t.toLowerCase().includes(x) || x.includes(c.t.toLowerCase())) return true;
    return false;
  };
  const paras = tidyReply(result.reply)
    .map((para) =>
      para
        .split("\n")
        .filter((l) => !/^\s*\[[^\]]+\]\s*$/.test(l))
        // check every bullet, also several on one line ("… • A • B")
        .map((l) => {
          if (!l.includes("•")) return l;
          const [lead, ...items] = l.split("•");
          const kept = items.map((x) => x.trim()).filter((x) => x && known(x));
          return [lead.trim(), ...kept.map((x) => `• ${x}`)].filter(Boolean).join("\n");
        })
        .filter(Boolean)
        .join("\n")
        .replace(/\s*\[(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day[^\]]*\]\s*/g, " ")
        .trim()
    )
    .filter(Boolean);
  const sessions = result.sessions.map((id) => p.sessionById.get(id)).filter((s): s is NonNullable<typeof s> => !!s);
  const shown = all ? sessions : sessions.slice(0, 4);
  // The room is shown once in the header when every session is in it
  const oneRoom = !!result.room && sessions.every((s) => s.r != null && p.roomById.get(s.r)?.n === result.room?.name);
  return (
    <div className="w-full overflow-hidden rounded-2xl rounded-tl-md border bg-card shadow-sm">
      <div className="space-y-2 p-4">
        <p className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1 text-primary">
            <Sparkle aria-hidden className="size-3.5" /> Compass AI
          </span>
          {result.room && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-accent-foreground">
              <MapPin aria-hidden className="size-3.5" /> {result.room.name}
            </span>
          )}
        </p>
        <span className="sr-only">Compass: </span>
        <div className="space-y-2 leading-relaxed">
          {paras.length ? paras.map((x, i) => <p key={i} className="whitespace-pre-line">{x}</p>) : <p>Here’s what I found.</p>}
        </div>
      </div>
      {sessions.length > 0 && (
        <div className="border-t bg-muted/30 px-4 pt-1 pb-2">
          <p className="pt-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">
            {sessions.length} {sessions.length === 1 ? "session" : "sessions"}
          </p>
          <ul className="divide-y" aria-label="Sessions the agent found">
            {shown.map((s) => (
              <ChatSessionRow key={s.id} s={s} p={p} showRoom={!oneRoom} onAdded={onAdded} />
            ))}
          </ul>
          {sessions.length > 4 && (
            <button type="button" onClick={() => setAll(!all)} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary hover:underline">
              <ChevronDown aria-hidden className={cn("size-4 transition-transform", all && "rotate-180")} />
              {all ? "Show fewer" : `Show all ${sessions.length}`}
            </button>
          )}
        </div>
      )}
      {result.steps.length > 0 && (
        <details className="group border-t px-4 text-sm text-muted-foreground">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium">
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" /> How I found this
          </summary>
          <ol className="space-y-1.5 pb-3 pl-1">
            {result.steps.map((s, i) => {
              const ui = STEP_UI[s.tool] ?? { label: s.tool, icon: Search };
              return (
                <li key={i} className="flex items-start gap-2">
                  <ui.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>
                    <span className="font-medium text-foreground">{ui.label}:</span> {s.summary}
                  </span>
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </div>
  );
}
