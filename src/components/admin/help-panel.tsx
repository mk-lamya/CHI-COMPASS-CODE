"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatComposer, ChatMedia } from "@/components/chat-media";
import type { ChatMediaInfo } from "@/lib/social";
import { Btn } from "@/components/ui-bits";
import { cn } from "@/lib/utils";

export type HelpStatus = "available" | "busy" | "away";
type Member = { id: string; name: string; status: HelpStatus };
type Chat = { id: string; attendeeName: string; orgId: string; orgName: string; open: boolean; at: number; msgs: { from: "attendee" | "organiser"; text: string; at: number; media?: ChatMediaInfo }[]; unread: number };
export type HelpState = { me: { id: string; status: HelpStatus; chair: boolean }; team: Member[]; chats: Chat[] };

export const STATUS_LABEL: Record<HelpStatus, string> = { available: "Available", busy: "Busy", away: "Away" };
export const STATUS_DOT: Record<HelpStatus, string> = { available: "bg-[var(--ok)]", busy: "bg-[var(--warn)]", away: "bg-muted-foreground" };

async function call(body?: object): Promise<HelpState> {
  const r = await fetch("/api/admin/help", { method: body ? "POST" : "GET", cache: "no-store", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
  return j;
}

/** Polls the help desk every 5 seconds for the whole dashboard (unread badge and new-chat alerts), even on other tabs. */
export function useHelpDesk() {
  const [data, setData] = useState<HelpState | null>(null);
  const [alert, setAlert] = useState("");
  const seen = useRef<number | null>(null);
  const load = useCallback(async (body?: object) => {
    const d = await call(body);
    const unread = d.chats.reduce((n, c) => n + c.unread, 0);
    // Tell the organizer (on screen, for screen readers, and in the tab title) when new attendee messages arrive
    if (seen.current !== null && unread > seen.current) setAlert(`New message from an attendee in Help chats (${unread} unread).`);
    seen.current = unread;
    document.title = unread ? `(${unread}) Organizer dashboard` : "Organizer dashboard";
    setData(d);
    return d;
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void load().catch(() => {}), 0);
    const t = setInterval(() => document.visibilityState === "visible" && load().catch(() => {}), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);
  const unread = data?.chats.reduce((n, c) => n + c.unread, 0) ?? 0;
  return { data, load, unread, alert, clearAlert: () => setAlert("") };
}

/** My availability, shown in the dashboard header of every organizer. */
export function StatusPicker({ desk }: { desk: ReturnType<typeof useHelpDesk> }) {
  const status = desk.data?.me.status;
  if (!status) return null;
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span aria-hidden className={cn("size-3 rounded-full", STATUS_DOT[status])} />
      <span className="font-bold">My status</span>
      <select value={status} onChange={(e) => void desk.load({ action: "status", status: e.target.value }).catch(() => {})} className="min-h-11 rounded-lg border bg-background px-2">
        {(Object.keys(STATUS_LABEL) as HelpStatus[]).map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function HelpPanel({ desk }: { desk: ReturnType<typeof useHelpDesk> }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const d = desk.data;
  const chat = d?.chats.find((c) => c.id === openId) ?? null;
  const act = async (body: object) => {
    setErr("");
    try {
      await desk.load(body);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };
  if (!d) return <p role="status">Loading…</p>;
  const list = d.chats;

  return (
    <section aria-labelledby="help-h" className="space-y-5">
      <h2 id="help-h" className="text-2xl font-bold">
        Help chats
      </h2>
      <p className="text-muted-foreground">
        Attendees the assistant couldn’t help are connected to one team member at random: available members first, then busy ones. Away members get no new chats. Set your status at the top of the dashboard.
        {d.me.chair && " As conference chair you are on the team too (attendees can be connected to you), and you can also read every chat and set each member’s status."}
      </p>

      <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
        <div className="space-y-5">
          <section aria-labelledby="team-h" className="rounded-2xl border bg-card p-4">
            <h3 id="team-h" className="mb-2 font-bold">
              Organizing team
            </h3>
            <ul className="space-y-1.5">
              {!d.team.length && <p className="text-sm text-muted-foreground">No team members yet. Organizers who create an account join the team.</p>}
              {d.team.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm">
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", STATUS_DOT[m.status])} />
                  <span className="flex-1">{m.name}</span>
                  {d.me.chair && m.id !== d.me.id ? (
                    <select
                      aria-label={`Status of ${m.name}`}
                      value={m.status}
                      onChange={(e) => void act({ action: "status", member: m.id, status: e.target.value })}
                      className="min-h-11 rounded-lg border bg-background px-2"
                    >
                      {(Object.keys(STATUS_LABEL) as HelpStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-muted-foreground">{STATUS_LABEL[m.status]}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="chats-h" className="rounded-2xl border bg-card p-4">
            <h3 id="chats-h" className="mb-2 font-bold">
              {d.me.chair ? "All chats" : "My chats"}
            </h3>
            {!list.length && <p className="text-sm text-muted-foreground">No chats yet.</p>}
            <ul className="space-y-1">
              {list.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-current={c.id === openId || undefined}
                    onClick={() => {
                      setOpenId(c.id);
                      if (c.unread) void act({ action: "seen", id: c.id });
                    }}
                    className={cn("flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-muted", c.id === openId && "bg-muted")}
                  >
                    <span className="flex-1">
                      <span className="block font-bold">{c.attendeeName}</span>
                      <span className="block text-muted-foreground">
                        {c.open ? "Open" : "Ended"}
                        {d.me.chair && ` · ${c.orgName}`}
                      </span>
                    </span>
                    {c.unread > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{c.unread} new</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-label="Conversation" className="min-h-64 rounded-2xl border bg-card p-4">
          {!chat && <p className="text-muted-foreground">Choose a chat to read it and reply.</p>}
          {chat && (
            <div className="space-y-3">
              <h3 className="text-lg font-bold">
                {chat.attendeeName} <span className="font-normal text-muted-foreground">· with {chat.orgName}</span>
              </h3>
              <ol role="log" aria-live="polite" className="max-h-[50vh] space-y-2 overflow-y-auto">
                {chat.msgs.map((m, i) => (
                  <li key={i} className={cn("flex", m.from === "organiser" ? "justify-end" : "justify-start")}>
                    <p className={cn("max-w-[85%] rounded-2xl px-4 py-2.5", m.from === "organiser" ? "bg-primary text-primary-foreground" : "border bg-background")}>
                      <span className="sr-only">{m.from === "organiser" ? chat.orgName : chat.attendeeName}: </span>
                      {m.media && <ChatMedia media={m.media} alt={m.text} from={m.from === "organiser" ? "you" : chat.attendeeName} mine={m.from === "organiser"} />}
                      {m.text}
                      <span className={cn("mt-1 block text-xs", m.from === "organiser" ? "opacity-80" : "text-muted-foreground")}>
                        {new Date(m.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </p>
                  </li>
                ))}
              </ol>
              {chat.open && chat.orgId === d.me.id && (
                <ChatComposer thread={`help:${chat.id}`} label={`Reply to ${chat.attendeeName}`} onSend={(text, media) => act({ action: "send", id: chat.id, text, media })} />
              )}
              {chat.open && (
                <Btn variant="outline" onClick={() => void act({ action: "close", id: chat.id })}>
                  End chat
                </Btn>
              )}
            </div>
          )}
          <p role="status" className="mt-2 font-medium text-[var(--warn)] empty:hidden">
            {err}
          </p>
        </section>
      </div>
    </section>
  );
}
