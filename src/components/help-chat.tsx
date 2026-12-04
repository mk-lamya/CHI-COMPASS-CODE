"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, Headset } from "lucide-react";
import { ChatComposer, ChatMedia } from "@/components/chat-media";
import type { ChatMediaInfo } from "@/lib/social";
import { Btn } from "@/components/ui-bits";
import { api, useLive } from "@/components/connect/common";
import { useNotifications } from "@/components/notifications";
import { cn } from "@/lib/utils";

type Status = "available" | "busy" | "away";
export type HelpChatView = { id: string; attendeeName: string; orgName: string; orgStatus: Status; open: boolean; msgs: { from: "attendee" | "organiser"; text: string; at: number; media?: ChatMediaInfo }[]; unread: number };
const STATUS_TEXT: Record<Status, string> = { available: "Available", busy: "Busy: may take a little longer to reply", away: "Away" };
const DOT: Record<Status, string> = { available: "bg-[var(--ok)]", busy: "bg-[var(--warn)]", away: "bg-muted-foreground" };

/** One chat with the organizing committee: on /help and in Connect → Chats ("Organizing committee"). */
export function HelpThread({ id, className, onSeen }: { id: string; className?: string; /** the time of the newest message, once shown (for "new" marks in Chats) */ onSeen?: (at: number) => void }) {
  const { data, setData, error, setError } = useLive<{ chat: HelpChatView | null }>(`/api/help?seen=1&id=${encodeURIComponent(id)}`, 5000);
  const notify = useNotifications();
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const chat = data?.chat ?? null;
  const newest = chat?.msgs.at(-1)?.at;
  useEffect(() => {
    log.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
    if (newest) onSeen?.(newest);
  }, [newest, onSeen]);

  const run = async (body: object) => {
    setBusy(true);
    setError("");
    try {
      setData(await api<{ chat: HelpChatView | null }>("/api/help", "POST", { ...body, id }));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const time = (at: number) => new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  if (!data) return <p role="status" className="p-5">{error || "Loading…"}</p>;
  if (!chat) return <p className="p-5 text-muted-foreground">This chat is no longer available.</p>;

  return (
    <section aria-labelledby={`org-${id}`} className={cn("flex min-h-0 flex-1 flex-col gap-3 p-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`org-${id}`} className="flex items-center gap-2 text-lg font-bold">
          <Headset aria-hidden className="size-5 text-primary" />
          {chat.orgName} <span className="font-normal text-muted-foreground">· Organizing committee</span>
        </h2>
        {chat.open && (
          <p className="inline-flex items-center gap-2 text-sm">
            <span aria-hidden className={cn("size-2.5 rounded-full", DOT[chat.orgStatus])} />
            {STATUS_TEXT[chat.orgStatus]}
          </p>
        )}
      </div>
      {/* The live region is a wrapper: a list itself can't have the "log" role */}
      <div ref={log} role="log" aria-live="polite" aria-label="Messages" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto">
      <ol className="space-y-2">
        {chat.msgs.map((m, i) => (
          <li key={i} className={cn("flex", m.from === "attendee" ? "justify-end" : "justify-start")}>
            <p className={cn("max-w-[85%] rounded-2xl px-4 py-2.5", m.from === "attendee" ? "bg-primary text-primary-foreground" : "border bg-background")}>
              <span className="sr-only">{m.from === "attendee" ? "You" : chat.orgName}: </span>
              {m.media && <ChatMedia media={m.media} alt={m.text} from={m.from === "attendee" ? "you" : chat.orgName} mine={m.from === "attendee"} />}
              {m.text}
              <span className={cn("mt-1 block text-xs", m.from === "attendee" ? "opacity-80" : "text-muted-foreground")}>{time(m.at)}</span>
            </p>
          </li>
        ))}
        {chat.open && !chat.msgs.some((m) => m.from === "organiser") && <li className="text-sm text-muted-foreground">{chat.orgName} has been notified and will reply here.</li>}
        {!chat.open && <li className="text-sm text-muted-foreground">This chat has ended. To ask something else, tap “Talk to an organizer” in the assistant.</li>}
      </ol>
      </div>
      {chat.open && (
        <>
          <ChatComposer thread={`help:${id}`} label={`Message to ${chat.orgName}`} color="#a8325a" onSend={(text, media) => run({ action: "send", text, media })} />
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {notify.state === "off" && (
              <Btn variant="outline" onClick={notify.enable}>
                <Bell aria-hidden className="size-5" /> Notify me when they reply
              </Btn>
            )}
            <Btn variant="outline" onClick={() => void run({ action: "close" })} disabled={busy}>
              End this chat
            </Btn>
          </div>
        </>
      )}
      <p role="status" className="font-medium text-[var(--warn)] empty:hidden">
        {error}
      </p>
    </section>
  );
}
