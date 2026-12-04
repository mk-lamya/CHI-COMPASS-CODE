"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRightLeft, Camera, Copy, Download, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { useApp } from "@/lib/store";
import { applySnapshot, decodeSnapshot, encodeSnapshot, takeSnapshot, type Snapshot } from "@/lib/sync";
import { useHydrated } from "@/components/providers";
import { Btn, Loading, PageTitle } from "@/components/ui-bits";

const Scanner = dynamic(() => import("@yudiel/react-qr-scanner").then((m) => m.Scanner), { ssr: false });

export default function SyncPage() {
  const ready = useHydrated();
  const app = useApp();
  const [link, setLink] = useState("");
  const [incoming, setIncoming] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState("");
  const [scan, setScan] = useState(false);
  const [paste, setPaste] = useState("");

  // Build this device's sync link whenever its data changes
  const snapKey = JSON.stringify([app.prefs, app.needs, app.interests, app.discover, app.saved, app.card, app.onboarded]);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    encodeSnapshot(takeSnapshot()).then((code) => live && setLink(`${window.location.origin}/sync#${code}`));
    return () => {
      live = false;
    };
  }, [ready, snapKey]);

  // Opening a sync link on this device shows what will be imported
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (!h) return;
      decodeSnapshot(h).then((s) => {
        setIncoming(s);
        setStatus(s ? "" : "This sync link isn't valid. It may have been cut off when copying.");
      });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (!ready) return <Loading />;

  const open = (input: string) =>
    decodeSnapshot(input).then((s) => {
      setScan(false);
      setIncoming(s);
      setStatus(s ? "" : "That isn't a valid CHI Compass sync code.");
    });

  const importNow = () => {
    if (!incoming) return;
    applySnapshot(incoming);
    setIncoming(null);
    history.replaceState(null, "", "/sync");
    setStatus(`Done! ${incoming.saved.length} planned sessions, ${incoming.interests.length} topics, your card and settings are now on this device.`);
  };

  return (
    <div className="space-y-8">
      <PageTitle title="Sync devices" intro="Copy your plan to another phone or laptop. No account needed." icon={ArrowRightLeft} />
      <p className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm font-medium">
        <ShieldCheck aria-hidden className="size-4 text-primary" /> Your data travels inside the code · nothing is uploaded
      </p>

      {incoming && (
        <section aria-labelledby="in-h" role="alertdialog" className="space-y-4 rounded-2xl border-2 border-primary bg-card p-5">
          <h2 id="in-h" className="inline-flex items-center gap-2 text-2xl font-bold">
            <Download aria-hidden className="size-6 text-primary" /> Import to this device?
          </h2>
          <ul className="flex flex-wrap gap-2">
            {[
              `${incoming.saved.length} planned sessions`,
              `${incoming.interests.length} topics`,
              incoming.card.name ? `Card: ${incoming.card.name}` : "Interest card",
              `${incoming.needs.energy ?? "medium"} energy`,
              "Display settings",
            ].map((t) => (
              <li key={t} className="rounded-full bg-muted px-3 py-1 text-sm font-medium capitalize">
                {t}
              </li>
            ))}
          </ul>
          <p>This replaces the plan, interests, card and settings currently on this device.</p>
          <div className="flex flex-wrap gap-3">
            <Btn onClick={importNow} autoFocus className="rounded-full">
              <Download aria-hidden className="size-5" /> Import
            </Btn>
            <Btn
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setIncoming(null);
                history.replaceState(null, "", "/sync");
              }}
            >
              Cancel
            </Btn>
          </div>
        </section>
      )}

      <p role="status" className="font-medium empty:hidden">
        {status}
        {status.startsWith("Done") && (
          <>
            {" "}
            <Link href="/plan" className="text-primary underline">
              Open my plan
            </Link>
          </>
        )}
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="send-h" className="space-y-4 rounded-2xl border bg-card p-5">
          <h2 id="send-h" className="inline-flex items-center gap-2 text-2xl font-bold">
            <Upload aria-hidden className="size-6 text-primary" /> Send from this device
          </h2>
          <p className="text-muted-foreground">On your other device, scan this code with the camera or open the link.</p>
          <div className="mx-auto max-w-xs rounded-xl border-4 border-foreground bg-white p-4">
            {link ? (
              <QRCodeSVG value={link} size={512} level="L" marginSize={2} className="h-auto w-full" title="Sync QR code for this device" />
            ) : (
              <p className="py-20 text-center text-muted-foreground">Preparing…</p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Contains {app.saved.length} planned sessions, {app.interests.length} topics, your card and settings.
          </p>
          <Btn
            variant="outline"
            className="w-full rounded-full"
            disabled={!link}
            onClick={() => navigator.clipboard.writeText(link).then(() => setStatus("Sync link copied."), () => setStatus("Could not copy."))}
          >
            <Copy aria-hidden className="size-5" /> Copy sync link
          </Btn>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <RefreshCw aria-hidden className="mt-0.5 size-4 shrink-0" />
            This copies a snapshot. If you change your plan later, sync again. Only share it with yourself: anyone with the link can see your
            plan and card.
          </p>
        </section>

        <section aria-labelledby="recv-h" className="space-y-4 rounded-2xl border bg-card p-5">
          <h2 id="recv-h" className="inline-flex items-center gap-2 text-2xl font-bold">
            <Download aria-hidden className="size-6 text-primary" /> Receive on this device
          </h2>
          <Btn className="w-full rounded-full" onClick={() => setScan(!scan)} aria-expanded={scan}>
            <Camera aria-hidden className="size-5" /> {scan ? "Close camera" : "Scan a sync code"}
          </Btn>
          {scan && (
            <div className="overflow-hidden rounded-xl border">
              <Scanner
                onScan={(codes) => codes[0]?.rawValue && open(codes[0].rawValue)}
                onError={() => setStatus("Camera not available. Paste the link instead.")}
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
            <label htmlFor="sync-paste" className="block font-medium">
              …or paste a sync link
            </label>
            <input id="sync-paste" value={paste} onChange={(e) => setPaste(e.target.value)} className="min-h-11 w-full rounded-lg border-2 bg-background px-3" />
            <Btn type="submit" variant="outline" className="w-full rounded-full">
              Check link
            </Btn>
          </form>
        </section>
      </div>
    </div>
  );
}
