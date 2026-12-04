"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Headset } from "lucide-react";
import { useApp } from "@/lib/store";
import { Btn, PageTitle } from "@/components/ui-bits";
import { api, useLive } from "@/components/connect/common";
import { HelpThread, type HelpChatView } from "@/components/help-chat";

/** Talk to an organizer: opened from the assistant when the agent can't help. ?q= is the attendee's question. */
export default function HelpPage() {
  return (
    <Suspense>
      <Help />
    </Suspense>
  );
}

function Help() {
  const q = useSearchParams().get("q") ?? "";
  const myName = useApp((s) => s.card.name);
  const { data, setData, error, setError } = useLive<{ chat: HelpChatView | null }>("/api/help", 5000);
  const [name, setName] = useState(myName);
  const [text, setText] = useState(q);
  const [busy, setBusy] = useState(false);
  const chat = data?.chat ?? null;

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      setData(await api<{ chat: HelpChatView | null }>("/api/help", "POST", { action: "start", name, text }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageTitle title="Talk to an organizer" icon={Headset} intro="A member of the CHI organizing team answers here. Available organizers are asked first." />
      {!data && !error && <p role="status">Loading…</p>}

      {data && !chat && (
        <form
          className="space-y-4 rounded-2xl border bg-card p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <label className="block space-y-1.5">
            <span className="font-bold">Your name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" className="block min-h-11 w-full rounded-lg border bg-background px-3" />
          </label>
          <label className="block space-y-1.5">
            <span className="font-bold">What do you need help with?</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={4} required className="block w-full rounded-lg border bg-background p-3" />
          </label>
          <Btn type="submit" disabled={busy || !text.trim()}>
            <Headset aria-hidden className="size-5" /> Connect me to an organizer
          </Btn>
        </form>
      )}

      {chat && <HelpThread key={chat.id} id={chat.id} className="max-h-[70vh] rounded-2xl border bg-card" />}
      {chat && (
        <p className="text-sm text-muted-foreground">
          This chat is also in{" "}
          <Link href={`/chat?t=${encodeURIComponent(`help:${chat.id}`)}`} className="text-primary underline">
            Connect → Chats
          </Link>
          , under “Organizing committee”.
        </p>
      )}
      <p role="status" className="font-medium text-[var(--warn)] empty:hidden">
        {!chat && error}
      </p>
    </div>
  );
}
