"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Handshake, MessagesSquare, Pencil } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { asGender, useAdmin } from "@/lib/store";
import { useHydrated } from "@/components/providers";
import { Loading, PageTitle } from "@/components/ui-bits";
import { useLive } from "@/components/connect/common";
import { ProfileView } from "@/components/profile-view";
import type { ChatPerson } from "@/lib/social";

/** The profile of someone you share a chat with (opened by tapping their avatar). */
export default function ChatProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Person />
    </Suspense>
  );
}

function Person() {
  const q = useSearchParams();
  const t = q.get("t") ?? "", m = q.get("m") ?? "";
  const ready = useHydrated();
  const meetings = useAdmin((s) => s.features?.meetings);
  const { data: p, error: pErr } = useProgramme();
  const { data, error } = useLive<ChatPerson>(ready && t ? `/api/chat/profile?t=${encodeURIComponent(t)}${m ? `&m=${encodeURIComponent(m)}` : ""}` : null, 60000);
  const back = `/chat?t=${encodeURIComponent(t)}`;
  const backLink = (
    <Link href={t ? back : "/chat"} className="group mb-3 inline-flex min-h-11 items-center gap-2 rounded-full pr-3 font-bold text-primary hover:bg-primary/5">
      <ArrowLeft aria-hidden className="size-5 transition-transform group-hover:-translate-x-0.5" /> Back to the chat
    </Link>
  );
  if (!ready || !p || (!data && !error && t)) return <Loading error={pErr} />;
  if (!data)
    return (
      <div>
        {backLink}
        <PageTitle title="Profile" />
        <p role="alert" className="rounded-2xl border bg-card p-5">
          {error || "This profile isn’t available."}
        </p>
      </div>
    );
  return (
    <div>
      {backLink}
      <ProfileView card={{ name: data.name, person: data.person ?? undefined, gender: asGender(data.gender), line: data.line, topics: data.topics, connect: data.connect }} p={p} label={data.mine ? "Your profile" : "Profile"} badge={{ domain: data.domain, guest: data.guest }}>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={back} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground">
            <MessagesSquare aria-hidden className="size-5" /> Open the chat
          </Link>
          {data.mine && (
            <Link href="/card" className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-5 font-bold hover:bg-muted">
              <Pencil aria-hidden className="size-5" /> Edit
            </Link>
          )}
          {meetings && data.meetId && !t.startsWith("dm:") && (
            <Link href={`/meet?to=${encodeURIComponent(data.meetId)}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-5 font-bold text-primary hover:bg-primary/10">
              <Handshake aria-hidden className="size-5" /> Ask for a meeting
            </Link>
          )}
        </div>
      </ProfileView>
    </div>
  );
}
