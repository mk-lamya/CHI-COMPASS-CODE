"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Mic, Pause, Play, Send, Square, X } from "lucide-react";
import { VOICE_MAX_SECS, type ChatMediaInfo } from "@/lib/social";
import { transcribe } from "@/lib/stt-client";
import { authHeaders } from "@/components/connect/common";
import { cn } from "@/lib/utils";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ---------------- showing ---------------- */
/** Files are private: they are fetched with the device key and kept only while the app is open. */
const urls = new Map<string, Promise<string>>();
const fileUrl = (id: string) => {
  let u = urls.get(id);
  if (!u) {
    u = fetch(`/api/chat/media?id=${encodeURIComponent(id)}`, { headers: authHeaders(), cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error("gone");
      return URL.createObjectURL(await r.blob());
    });
    u.catch(() => urls.delete(id));
    urls.set(id, u);
  }
  return u;
};

export function ChatMedia({ media, alt, from, mine }: { media: ChatMediaInfo; /** the caption */ alt: string; from: string; mine: boolean }) {
  const [url, setUrl] = useState("");
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let on = true;
    fileUrl(media.id).then(
      (u) => on && setUrl(u),
      () => on && setGone(true)
    );
    return () => void (on = false);
  }, [media.id]);
  if (gone) return <p className="italic">This {media.kind === "image" ? "photo" : "voice message"} couldn’t be loaded.</p>;
  if (media.kind === "image") return <Photo url={url} media={media} alt={alt || `Photo from ${from}`} />;
  return (
    <>
      <Voice url={url} secs={media.secs ?? 0} from={from} mine={mine} />
      {/* A span, not a p: chat bubbles are often paragraphs already */}
      {media.text && (
        <span className="mt-1 block max-w-72 text-sm">
          <span className="font-bold">Transcript: </span>
          <span className="italic">“{media.text}”</span>
        </span>
      )}
    </>
  );
}

function Photo({ url, media, alt }: { url: string; media: ChatMediaInfo; alt: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} disabled={!url} aria-label={`Open photo: ${alt}`} className="my-1 block w-48 max-w-full overflow-hidden rounded-xl bg-black/10 sm:w-64" style={{ aspectRatio: Math.max(0.6, Math.min(1.8, (media.w ?? 4) / (media.h ?? 3))) }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file, shown from memory */}
        {url ? <img src={url} alt="" className="size-full object-cover" /> : <Loader2 aria-hidden className="m-auto size-6 animate-spin" />}
      </button>
      <dialog ref={dialog} aria-label={alt} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()} className="m-auto max-h-[92dvh] max-w-[94vw] rounded-2xl bg-transparent p-0 backdrop:bg-black/80">
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- a private file, shown from memory */}
          {url && <img src={url} alt={alt} className="max-h-[90dvh] max-w-full rounded-2xl" />}
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close photo" className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full bg-black/70 text-white">
            <X aria-hidden className="size-6" />
          </button>
        </div>
      </dialog>
    </>
  );
}

function Voice({ url, secs, from, mine }: { url: string; secs: number; from: string; mine: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex w-48 max-w-full items-center gap-3 py-1 sm:w-56">
      <audio
        ref={audio}
        src={url || undefined}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setAt(0)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onError={() => url && setFailed(true)}
      />
      <button
        type="button"
        disabled={!url || failed}
        onClick={() => (playing ? audio.current?.pause() : audio.current?.play().catch(() => setFailed(true)))}
        aria-label={`${playing ? "Pause" : "Play"} the voice message from ${from}, ${secs} seconds`}
        className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-full", mine ? "bg-white text-[#17223d]" : "bg-primary text-primary-foreground")}
      >
        {!url ? <Loader2 aria-hidden className="size-5 animate-spin" /> : playing ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
      </button>
      <span className="min-w-0 flex-1">
        {failed ? (
          <span className="text-sm">This browser can’t play it.</span>
        ) : (
          <>
            <input
              type="range"
              min={0}
              max={Math.max(1, secs)}
              step={0.1}
              value={Math.min(at, Math.max(1, secs))}
              onChange={(e) => {
                setAt(Number(e.target.value));
                if (audio.current) audio.current.currentTime = Number(e.target.value);
              }}
              aria-label="Position in the voice message"
              aria-valuetext={`${mmss(at)} of ${mmss(secs)}`}
              className={cn("h-6 w-full", mine ? "accent-white" : "accent-[var(--primary)]")}
            />
            <span className="block text-xs tabular-nums">{mmss(playing || at ? at : secs)}</span>
          </>
        )}
      </span>
    </div>
  );
}

/* ---------------- sending ---------------- */
export type Attachment = { blob: Blob; url: string; kind: "image" | "audio"; w?: number; h?: number; secs?: number };

/** Photos are made smaller on the device (at most 1600 px), which also removes where and when they were taken. */
async function shrink(file: File): Promise<Attachment> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.82, 0.65, 0.45]) {
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    if (blob && blob.size < 1_900_000) return { blob, url: URL.createObjectURL(blob), kind: "image", w: c.width, h: c.height };
  }
  throw new Error("too large");
}

/** The first format this browser can record that the others can play. */
const audioType = () => ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));

/** Uploads an attachment to a chat; returns what to send with the message. */
export async function uploadAttachment(t: string, a: Attachment) {
  const r = await fetch(`/api/chat/media?t=${encodeURIComponent(t)}`, { method: "POST", headers: { ...authHeaders(), "Content-Type": a.blob.type.split(";")[0] || "application/octet-stream" }, body: a.blob });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "The file could not be sent.");
  // Voice messages get a transcript (Whisper on the app server), so people who can't listen can read them.
  // If it fails, the voice message is still sent, just without text.
  const text = a.kind === "audio" ? await transcribe(a.blob).catch(() => "") : "";
  return { id: j.id as string, w: a.w, h: a.h, secs: a.secs, ...(text ? { text } : {}) };
}

/** The photo and microphone buttons of a chat, and the preview of what is about to be sent. */
export function useAttachment(onError: (text: string) => void) {
  const [att, setAtt] = useState<Attachment | null>(null);
  const [secs, setSecs] = useState<number | null>(null); // recording when not null
  const rec = useRef<MediaRecorder | null>(null);
  const keep = useRef(true);
  const started = useRef(0);
  const clear = () => {
    setAtt((a) => {
      if (a) URL.revokeObjectURL(a.url);
      return null;
    });
  };
  const stop = (use: boolean) => {
    keep.current = use;
    if (rec.current?.state === "recording") rec.current.stop();
  };
  // Leaving the chat turns the microphone off
  useEffect(
    () => () => {
      keep.current = false;
      if (rec.current?.state === "recording") rec.current.stop();
    },
    []
  );
  const recording = secs !== null;
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSecs(s);
      if (s >= VOICE_MAX_SECS && rec.current?.state === "recording") rec.current.stop();
    }, 250);
    return () => clearInterval(t);
  }, [recording]);
  const record = async () => {
    onError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return onError(window.isSecureContext ? "This browser can’t record voice messages." : "Voice messages need a secure (https) address.");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return onError("The microphone isn’t available. Allow it for this site in your browser, then try again.");
    }
    const type = audioType();
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 });
    const parts: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const n = Math.min(VOICE_MAX_SECS, (Date.now() - started.current) / 1000);
      setSecs(null);
      if (!keep.current) return;
      if (n < 0.8) return onError("That was too short. Tap the microphone, speak, then tap Stop.");
      const blob = new Blob(parts, { type: r.mimeType });
      setAtt({ blob, url: URL.createObjectURL(blob), kind: "audio", secs: Math.max(1, Math.round(n)) });
    };
    rec.current = r;
    keep.current = true;
    started.current = Date.now();
    r.start(1000);
    setSecs(0);
  };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    onError("");
    try {
      setAtt(await shrink(file));
    } catch {
      onError("This photo couldn’t be read. Try a JPEG or PNG.");
    }
  };
  return { att, secs, record, stop, pick, clear, setAtt };
}
type Att = ReturnType<typeof useAttachment>;

export function AttachButtons({ a }: { a: Att }) {
  const file = useRef<HTMLInputElement>(null);
  const btn = "inline-flex size-12 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10 disabled:opacity-40 max-sm:-mx-1.5";
  return (
    <>
      <input ref={file} type="file" accept="image/*" tabIndex={-1} aria-hidden className="sr-only" onChange={(e) => (a.pick(e.target.files?.[0]), (e.target.value = ""))} />
      <button type="button" disabled={!!a.att} onClick={() => file.current?.click()} aria-label="Send a photo" title="Send a photo" className={btn}>
        <ImagePlus aria-hidden className="size-6" />
      </button>
      <button type="button" disabled={!!a.att} onClick={a.record} aria-label="Record a voice message" title="Record a voice message" className={btn}>
        <Mic aria-hidden className="size-6" />
      </button>
    </>
  );
}

/** While recording: the time, Stop and Cancel. */
export function RecordBar({ a }: { a: Att }) {
  return (
    <div className="flex min-h-12 items-center gap-3 rounded-3xl border-2 border-[#c62f45] px-4">
      <span aria-hidden className="size-3 animate-pulse rounded-full bg-[#c62f45]" />
      <p className="flex-1 font-bold">
        <span role="status">Recording</span> <span className="tabular-nums">{mmss(a.secs ?? 0)}</span> <span className="font-normal text-muted-foreground max-sm:hidden">of {mmss(VOICE_MAX_SECS)}</span>
      </p>
      <button type="button" onClick={() => a.stop(false)} className="inline-flex min-h-11 items-center px-2 font-bold">
        Cancel
      </button>
      <button type="button" autoFocus onClick={() => a.stop(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#c62f45] px-4 font-bold text-white">
        <Square aria-hidden className="size-4 fill-current" /> Stop
      </button>
    </div>
  );
}

export function AttachPreview({ a }: { a: Att }) {
  if (!a.att) return null;
  return (
    <div className="pop-in mb-2 flex items-center gap-3 rounded-2xl border bg-background p-2">
      {a.att.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local preview
        <img src={a.att.url} alt="The photo you chose" className="size-16 rounded-xl object-cover" />
      ) : (
        <audio controls src={a.att.url} aria-label="Your voice message" className="h-11 min-w-0 flex-1" />
      )}
      <p className={cn("flex-1 text-sm text-muted-foreground", a.att.kind === "audio" && "max-sm:hidden")}>{a.att.kind === "image" ? "Say what’s in the photo, so people who can’t see it can follow." : "Write what you said, so people who can’t hear it can follow."}</p>
      <button type="button" onClick={a.clear} aria-label={a.att.kind === "image" ? "Remove the photo" : "Remove the voice message"} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted">
        <X aria-hidden className="size-5" />
      </button>
    </div>
  );
}

/**
 * A message box with the photo and voice buttons (as in the other chats), for chats that send with their own API:
 * `onSend` gets the text and the uploaded file (if any) and returns whether it was sent.
 */
export function ChatComposer({ thread, label, onSend, color = "var(--primary)" }: { thread: string; label: string; onSend: (text: string, media?: Awaited<ReturnType<typeof uploadAttachment>>) => Promise<boolean>; color?: string }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const media = useAttachment(setErr);
  const id = `msg-${thread.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <div>
      <AttachPreview a={media} />
      {media.secs !== null ? (
        <RecordBar a={media} />
      ) : (
        <form
          className="flex items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const sent = text, file = media.att;
            if (sending || (!sent.trim() && !file)) return;
            setSending(true);
            setErr("");
            let md: Awaited<ReturnType<typeof uploadAttachment>> | undefined;
            try {
              if (file) {
                setStatus(file.kind === "image" ? "Sending your photo…" : "Sending your voice message…");
                md = await uploadAttachment(thread, file);
              }
              if (await onSend(sent, md)) {
                setText("");
                if (file) media.clear();
              }
            } catch (x) {
              setErr((x as Error).message);
            } finally {
              setStatus("");
              setSending(false);
            }
          }}
        >
          <AttachButtons a={media} />
          <label htmlFor={id} className="sr-only">
            {label}
          </label>
          <textarea
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            maxLength={1000}
            placeholder={media.att ? "Caption…" : "Message…"}
            className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl border-2 bg-background px-4 py-2.5"
          />
          <button type="submit" disabled={sending || (!text.trim() && !media.att)} aria-label={media.att ? (media.att.kind === "image" ? "Send the photo" : "Send the voice message") : "Send"} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50" style={{ background: color }}>
            <Send aria-hidden className="size-5" />
          </button>
        </form>
      )}
      <p role="status" className="mt-1 text-sm empty:hidden">
        {status}
      </p>
      <p role="alert" className="mt-1 text-sm font-medium text-[var(--warn)] empty:hidden">
        {err}
      </p>
    </div>
  );
}
