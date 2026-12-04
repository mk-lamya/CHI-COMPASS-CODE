"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Ban, Headset, Landmark, Lock, MessagesSquare, Presentation, Send, Trash2, Unlock, Users } from "lucide-react";
import { useApp } from "@/lib/store";
import { CHAT_KIND_LABEL, type ChatKind, type ChatThread, type ChatView } from "@/lib/social";

/** Each kind of chat has its own color and icon (white text stays readable on the color). */
const CHAT_UI: Record<ChatKind, { icon: typeof Users; color: string; short: string }> = {
  dm: { icon: Lock, color: "#2a71ac", short: "Private" },
  meetup: { icon: Users, color: "#b5521a", short: "Meetups" },
  outing: { icon: Landmark, color: "#6a4fa3", short: "Outings" },
  session: { icon: Presentation, color: "#1f7a4d", short: "Sessions" },
  organizer: { icon: Headset, color: "#a8325a", short: "Organizing committee" },
};
const ORDER: ChatKind[] = ["dm", "meetup", "outing", "session", "organizer"];
import { Loading } from "@/components/ui-bits";
import { AttachButtons, AttachPreview, ChatMedia, RecordBar, uploadAttachment, useAttachment } from "@/components/chat-media";
import { LetterAvatar } from "@/components/avatar";
import { HelpThread } from "@/components/help-chat";
import { FeaturePage, Status, api, useLive } from "@/components/connect/common";
import { cn } from "@/lib/utils";

/** Which session chats this device has opened, and when each chat was last read (for "new" badges). Local only. */
const LOCAL = "chi-compass-chats";
type Local = { sessions: number[]; seen: Record<string, number> };
const readLocal = (): Local => {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL) ?? "null");
    if (v?.seen) return v;
  } catch {}
  return { sessions: [], seen: {} };
};
const saveLocal = (l: Local) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(l));
  } catch {}
};

/**
 * Chats: private chats with people whose meeting request was accepted, meetup group chats and open session chats.
 * /chat lists them; /chat?t=<thread id> opens one. Messages are deleted 7 days after the conference.
 */
export default function ChatPage() {
  return (
    <Suspense fallback={<Loading />}>
      <FeaturePage feature="chat" banner={["tab-chat", "People chatting on their phones"]} title="Chats" intro="Talk with the people you’re meeting, your meetup group, or everyone at a session. Messages are deleted a week after CHI." icon={MessagesSquare}>
        <Chats />
      </FeaturePage>
    </Suspense>
  );
}

/** Like most messaging apps: the list on the left and the open chat on the right; one at a time on phones. */
function Chats() {
  const t = useSearchParams().get("t");
  const box = useRef<HTMLDivElement>(null);
  // An open chat comes into view (below the page photo)
  useEffect(() => {
    if (t) box.current?.scrollIntoView({ block: "start" });
  }, [t]);
  return (
    <div ref={box} data-chat-open={t ? "" : undefined} className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] overflow-hidden rounded-3xl border bg-card shadow-sm lg:h-[70vh] lg:min-h-[32rem] lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className={cn("flex min-h-0 min-w-0 flex-col lg:border-r", t && "max-lg:hidden")}>
        <List open={t} />
      </div>
      <div className={cn("flex min-h-0 min-w-0 flex-col", !t && "max-lg:hidden")}>
        {t?.startsWith("help:") ? (
          <>
            <Link href="/chat" className="flex min-h-11 items-center gap-2 px-5 pt-3 font-bold text-primary lg:hidden">
              <ArrowLeft aria-hidden className="size-5" /> All chats
            </Link>
            <HelpThread key={t} id={t.slice(5)} onSeen={(at) => {
              const l = readLocal();
              l.seen[t] = at;
              saveLocal(l);
            }} />
          </>
        ) : t ? (
          <Thread key={t} id={t} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
            <span aria-hidden className="flex size-20 items-center justify-center rounded-full bg-primary/10 text-primary">
              <MessagesSquare className="size-10" />
            </span>
            <p className="text-lg font-bold text-foreground">Pick a chat</p>
            <p>Your messages open here.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** A chat's picture: the person's letter for private chats, the kind's icon for groups. */
function ChatAvatar({ kind, title, className }: { kind: ChatKind; title: string; className?: string }) {
  const ui = CHAT_UI[kind];
  if (kind === "dm") return <LetterAvatar name={title} className={cn("size-12 text-lg", className)} />;
  return (
    <span aria-hidden className={cn("flex size-12 shrink-0 items-center justify-center rounded-full text-white", className)} style={{ background: ui.color }}>
      <ui.icon className="size-6" />
    </span>
  );
}

const shortTime = (at: number, h24: boolean) => {
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: !h24 })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

function List({ open }: { open: string | null }) {
  const [local, setLocal] = useState(readLocal);
  const clock24 = useApp((s) => s.prefs.clock24);
  const [kind, setKind] = useState<ChatKind | "all">("all");
  const { data, error } = useLive<ChatThread[]>(`/api/chat?sessions=${local.sessions.join(",")}`, 10000);
  // The open chat has been read: refresh the "new" marks
  useEffect(() => {
    const t = setTimeout(() => setLocal(readLocal()), 600);
    return () => clearTimeout(t);
  }, [open, data]);
  if (!data)
    return (
      <div className="p-4">
        <Status error={error} text={error ? "" : "Loading your chats…"} />
      </div>
    );
  if (!data.length)
    return (
      <div className="space-y-4 p-5">
        <p className="text-lg font-bold">No chats yet</p>
        <ul className="space-y-3">
          {(
            [
              ["dm", "A private chat opens when a meeting request is accepted."],
              ["meetup", "Join a meetup to chat with its group."],
              ["outing", "Join an outing to plan it together."],
              ["session", "Open a session’s Q&A and choose “Session chat”."],
            ] as [ChatKind, string][]
          ).map(([k, text]) => (
            <li key={k} className="flex items-center gap-3">
              <ChatAvatar kind={k === "dm" ? "dm" : k} title="You" className="size-10 text-base" />
              <span className="text-sm text-muted-foreground">{text}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  const kinds = ORDER.filter((k) => data.some((c) => c.kind === k));
  const rows = data.filter((c) => kind === "all" || c.kind === kind);
  return (
    <>
      <div role="group" aria-label="Show chats" className="scroll-row flex gap-2 overflow-x-auto border-b p-3">
        {(["all", ...kinds] as const).map((k) => {
          const on = kind === k;
          const color = k === "all" ? "#2e4ea2" : CHAT_UI[k].color;
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => setKind(k)} className={cn("min-h-11 shrink-0 rounded-full border-2 px-4 text-sm font-bold transition-colors", on ? "text-white" : "bg-background hover:bg-muted")} style={on ? { background: color, borderColor: color } : undefined}>
              {k === "all" ? "All" : CHAT_UI[k].short}
            </button>
          );
        })}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {rows.map((c) => {
          const ui = CHAT_UI[c.kind];
          const fresh = open !== c.id && !!c.last && c.last.at > (local.seen[c.id] ?? 0);
          return (
            <li key={c.id}>
              <Link
                href={`/chat?t=${encodeURIComponent(c.id)}`}
                aria-current={open === c.id ? "page" : undefined}
                className={cn("flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-muted", open === c.id && "bg-muted")}
              >
                <ChatAvatar kind={c.kind} title={c.title} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className={cn("min-w-0 flex-1 truncate", fresh ? "font-bold" : "font-medium")}>{c.title}</span>
                    {c.last && <span className={cn("shrink-0 text-xs", fresh ? "font-bold text-primary" : "text-muted-foreground")}>{shortTime(c.last.at, clock24)}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={cn("line-clamp-1 min-w-0 flex-1 text-sm", fresh ? "font-medium" : "text-muted-foreground")}>
                      {c.blocked ? "Chat closed" : c.last ? `${c.kind === "dm" ? "" : c.last.name + ": "}${c.last.text}` : "Say hello"}
                    </span>
                    {fresh && (
                      <span className="pop-in size-3 shrink-0 rounded-full" style={{ background: ui.color }}>
                        <span className="sr-only">New messages</span>
                      </span>
                    )}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: ui.color }}>
                    <ui.icon aria-hidden className="size-3" /> {CHAT_KIND_LABEL[c.kind]}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Thread({ id }: { id: string }) {
  const { card, prefs } = useApp();
  const { data, setData, error } = useLive<ChatView>(`/api/chat?t=${encodeURIComponent(id)}`, 4000);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const media = useAttachment(setErr);
  const log = useRef<HTMLOListElement>(null);
  const count = data?.messages.length ?? 0;
  // Remember session chats and mark this chat as read
  useEffect(() => {
    if (!data) return;
    const l = readLocal();
    if (id.startsWith("s:") && !l.sessions.includes(Number(id.slice(2)))) l.sessions = [Number(id.slice(2)), ...l.sessions].slice(0, 30);
    l.seen[id] = data.messages.at(-1)?.at ?? Date.now();
    saveLocal(l);
  }, [data, id]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [count]);
  const run = async (method: "POST" | "PATCH", body: object, done: string) => {
    setErr("");
    try {
      setData(await api<ChatView>("/api/chat", method, body));
      setStatus(done);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };
  const time = useMemo(() => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: !prefs.clock24 }), [prefs.clock24]);
  const dayName = useMemo(() => new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }), []);
  if (!data) return <div className="p-4">{error ? <Status error={error} /> : <Loading />}</div>;
  const { thread } = data;
  const ui = CHAT_UI[thread.kind];
  const profile = (m?: string) => `/chat/profile?t=${encodeURIComponent(id)}${m ? `&m=${encodeURIComponent(m)}` : ""}`;
  return (
    <>
      <header className="flex items-center gap-3 px-3 py-2.5 text-white" style={{ background: `linear-gradient(120deg, ${ui.color}, color-mix(in oklab, ${ui.color} 72%, #17223d))` }}>
        <Link href="/chat" aria-label="All chats" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/15 lg:hidden">
          <ArrowLeft aria-hidden className="size-5" />
        </Link>
        {thread.kind === "dm" && !thread.blocked ? (
          <Link href={profile()} aria-label={`Open the profile of ${thread.title}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl pr-2 hover:bg-white/15">
            <ChatAvatar kind={thread.kind} title={thread.title} className="size-11 ring-2 ring-white/50" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg leading-tight font-bold">{thread.title}</h2>
              <span className="block truncate text-sm">Tap to see their profile</span>
            </div>
          </Link>
        ) : (
          <>
            <ChatAvatar kind={thread.kind} title={thread.title} className="size-11 ring-2 ring-white/50" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg leading-tight font-bold">{thread.title}</h2>
              <p className="truncate text-sm">{thread.subtitle}</p>
            </div>
          </>
        )}
        {thread.kind === "dm" && (
          <button
            type="button"
            title={thread.blocked ? "Reopen this chat" : "Block and close this chat"}
            aria-label={thread.blocked ? "Reopen this chat" : "Block and close this chat"}
            onClick={() => run("PATCH", { t: id, action: thread.blocked ? "unblock" : "block" }, thread.blocked ? "Chat reopened." : "Chat closed. Neither of you can send messages now.")}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/15"
          >
            {thread.blocked ? <Unlock aria-hidden className="size-5" /> : <Ban aria-hidden className="size-5" />}
          </button>
        )}
      </header>
      <ol
        ref={log}
        tabIndex={0}
        aria-label="Messages"
        aria-live="polite"
        className="min-h-64 flex-1 overflow-x-hidden overflow-y-auto px-3 py-4 max-lg:h-[44vh] max-lg:flex-none sm:px-5"
        style={{ background: `color-mix(in oklab, ${ui.color} 7%, var(--background))` }}
      >
        {data.messages.length === 0 && (
          <li className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
            <ChatAvatar kind={thread.kind} title={thread.title} className="size-16 text-2xl" />
            <span>No messages yet. Say hello!</span>
          </li>
        )}
        {data.messages.map((m, i) => {
          const prev = data.messages[i - 1], next = data.messages[i + 1];
          const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString();
          const same = (x?: typeof m) => !!x && x.mine === m.mine && x.name === m.name && Math.abs(x.at - m.at) < 5 * 60000;
          const first = newDay || !same(prev), last = !same(next) || new Date(next.at).toDateString() !== new Date(m.at).toDateString();
          return (
            <li key={m.id} className={cn("chat-in", first ? "mt-4" : "mt-1")}>
              {newDay && (
                <p className="mb-4 text-center">
                  <span className="rounded-full bg-card px-3 py-1 text-xs font-bold text-muted-foreground shadow-sm">{dayName.format(m.at)}</span>
                </p>
              )}
              <div className={cn("group flex items-end gap-2", m.mine && "flex-row-reverse")}>
                {!last ? (
                  <span className="w-8 shrink-0" />
                ) : thread.blocked || (!m.mine && m.name === "Anonymous") ? (
                  <LetterAvatar name={m.mine ? card.name || m.name : m.name} className="size-8 text-sm" />
                ) : (
                  // a 44px target around the 32px avatar
                  <Link href={m.mine ? "/card" : profile(m.id)} aria-label={m.mine ? "Open your profile" : `Open the profile of ${m.name}`} className="-m-1.5 shrink-0 rounded-full p-1.5 transition-transform hover:scale-110">
                    <LetterAvatar name={m.mine ? card.name || m.name : m.name} className="size-8 text-sm" />
                  </Link>
                )}
                <div className={cn("flex max-w-[78%] min-w-0 flex-col", m.mine ? "items-end" : "items-start")}>
                  {first && !m.mine && <span className="mb-0.5 px-1 text-xs font-bold text-muted-foreground">{m.name}{m.guest && <span className="font-normal"> · Attendee</span>}</span>}
                  <div
                    className={cn("rounded-2xl px-3.5 py-2 shadow-sm", m.mine ? "text-white" : "border bg-card", last && (m.mine ? "rounded-br-sm" : "rounded-bl-sm"))}
                    style={m.mine ? { background: `linear-gradient(135deg, ${ui.color}, color-mix(in oklab, ${ui.color} 82%, #17223d))` } : undefined}
                  >
                    <span className="sr-only">{m.mine ? "You" : m.name}: </span>
                    {m.media && <ChatMedia media={m.media} alt={m.text} from={m.mine ? "you" : m.name} mine={m.mine} />}
                    {m.text && <p className="break-words whitespace-pre-line">{m.text}</p>}
                  </div>
                  {last && <span className="mt-0.5 px-1 text-xs text-muted-foreground">{time.format(m.at)}</span>}
                </div>
                {m.mine && (
                  <button
                    type="button"
                    onClick={() => run("PATCH", { id: m.id, action: "delete" }, "Message deleted.")}
                    aria-label={`Delete your message: ${m.text.slice(0, 40) || (m.media?.kind === "image" ? "photo" : "voice message")}`}
                    className="inline-flex size-11 shrink-0 items-center justify-center self-center rounded-full text-muted-foreground transition-opacity max-sm:-mx-2 hover:bg-muted focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="border-t p-3">
        {data.canPost ? (
          <>
          <AttachPreview a={media} />
          {media.secs !== null ? <RecordBar a={media} /> : (
          <form
            className="flex items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const sent = text, file = media.att;
              if (sending || (!sent.trim() && !file)) return;
              setText(""); // at once, so the next message can be typed while this one is sending
              const back = () => setText((t) => t || sent);
              let md: Awaited<ReturnType<typeof uploadAttachment>> | undefined;
              if (file) {
                setSending(true);
                setErr("");
                setStatus(file.kind === "image" ? "Sending your photo…" : "Sending your voice message…");
                try {
                  md = await uploadAttachment(id, file);
                } catch (x) {
                  setStatus("");
                  setErr((x as Error).message);
                  setSending(false);
                  return back();
                }
              }
              const ok = await run("POST", { t: id, text: sent, media: md, name: card.name, profile: { person: card.person, gender: card.gender, line: card.line, topics: card.topics, connect: card.connect } }, "");
              setSending(false);
              if (ok) {
                if (file) media.clear();
              } else {
                setStatus("");
                back();
              }
            }}
          >
            <LetterAvatar name={card.name} className="mb-1 size-10 max-sm:hidden" />
            <AttachButtons a={media} />
            <label htmlFor="chat-text" className="sr-only">
              Message
            </label>
            <textarea
              id="chat-text"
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
            <button type="submit" disabled={sending || (!text.trim() && !media.att)} aria-label={media.att ? (media.att.kind === "image" ? "Send the photo" : "Send the voice message") : "Send"} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50" style={{ background: ui.color }}>
              <Send aria-hidden className="size-5" />
            </button>
          </form>
          )}
          </>
        ) : (
          <p className="rounded-2xl border border-dashed p-3 text-center text-muted-foreground">This chat is closed.</p>
        )}
        {data.canPost && <p className="mt-2 text-xs text-muted-foreground">People in this chat can open your profile by tapping your picture.</p>}
        <Status text={status} error={err} />
      </div>
    </>
  );
}
