"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ArrowRight, CheckCircle2, Camera, Copy, IdCard, ShieldCheck } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { CardFields, cardMissing } from "@/components/card-fields";
import { AccessNeeds } from "@/components/access-needs";
import Link from "next/link";
import { encodeCard, extractCode } from "@/lib/card";
import { useHydrated } from "@/components/providers";
import { Btn, Loading, PageTitle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";

const Scanner = dynamic(() => import("@yudiel/react-qr-scanner").then((m) => m.Scanner), { ssr: false });

export default function CardPage() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const router = useRouter();
  const { card } = useApp();
  const [scan, setScan] = useState(false);
  const [paste, setPaste] = useState("");
  const [status, setStatus] = useState("");

  if (!p || !ready) return <Loading error={error} />;
  const complete = cardMissing(card).length === 0;

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = `${origin}/card/view#${encodeCard(card)}`;
  const open = (input: string) => router.push(`/card/view#${extractCode(input)}`);

  return (
    <div className="page-in">
      <Link href="/settings" className="group mb-3 inline-flex min-h-11 items-center gap-2 rounded-full pr-3 font-bold text-primary hover:bg-primary/5">
        <ArrowLeft aria-hidden className="size-5 transition-transform group-hover:-translate-x-0.5" /> Settings
      </Link>
      <PageTitle title="Profile" intro="Who you are at CHI. Show the code to connect." icon={IdCard} />
      <PageBanner id="tab-card" alt="Conference attendees wearing name badges meeting outside during a break" focus="upper" />
      <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm font-medium">
        <ShieldCheck aria-hidden className="size-4 text-primary" /> Stays on your device until you use Connect or Community
      </p>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <form onSubmit={(e) => e.preventDefault()}>
            <CardFields topics={p.topics} />
          </form>
          <AccessNeeds />
          {complete ? (
            <div className="pop-in flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[var(--ok)] bg-card p-4" role="status">
              <CheckCircle2 aria-hidden className="size-7 shrink-0 text-[var(--ok)]" />
              <p className="min-w-48 flex-1">
                <span className="block font-bold">Your profile is ready</span>
                <span className="text-sm text-muted-foreground">Live Q&amp;A, meetups, meeting requests and chats are now open to you.</span>
              </p>
              <Link href="/connect" className="lift inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground">
                Go to Connect <ArrowRight aria-hidden className="size-5" />
              </Link>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">To open Connect, your profile still needs: {cardMissing(card).join(", ")}.</p>
          )}
        </div>

        <aside aria-labelledby="qr-h" className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <h2 id="qr-h" className="text-xl font-bold">
            Show this to someone
          </h2>
          <div data-tour="qr" className="rounded-xl border-4 border-foreground bg-white p-4">
            <QRCodeSVG value={url} size={512} level="M" className="h-auto w-full" title="QR code for your profile" marginSize={2} />
          </div>
          <Btn
            variant="outline"
            className="w-full"
            onClick={() => navigator.clipboard.writeText(url).then(() => setStatus("Link copied."), () => setStatus("Could not copy."))}
          >
            <Copy aria-hidden className="size-5" /> Copy my profile link
          </Btn>
          <a href={url} className="block text-center text-sm text-primary underline">
            Preview my profile
          </a>

          <h2 className="pt-4 text-xl font-bold">Scan someone&apos;s profile</h2>
          <Btn className="w-full" onClick={() => setScan(!scan)} aria-expanded={scan}>
            <Camera aria-hidden className="size-5" /> {scan ? "Close camera" : "Scan a code with the camera"}
          </Btn>
          {scan && (
            <div className="overflow-hidden rounded-xl border">
              <Scanner
                onScan={(codes) => codes[0]?.rawValue && open(codes[0].rawValue)}
                onError={() => setStatus("Camera not available. Paste the link below instead.")}
                formats={["qr_code"]}
              />
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (paste.trim()) open(paste);
            }}
            className="space-y-2"
          >
            <label htmlFor="paste" className="block font-medium">
              …or paste a profile link
            </label>
            <input id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} className="min-h-11 w-full rounded-lg border-2 bg-background px-3" />
            <Btn type="submit" variant="outline" className="w-full">
              Open profile
            </Btn>
          </form>
          <p role="status" className="text-sm font-medium empty:hidden">
            {status}
          </p>
        </aside>
      </div>
    </div>
  );
}
