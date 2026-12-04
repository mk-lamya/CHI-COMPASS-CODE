import type { Metadata } from "next";
import { PHOTOS } from "@/components/photo";

export const metadata: Metadata = { title: "About, privacy & accessibility" };

export default function About() {
  return (
    <div className="max-w-4xl space-y-8 text-lg">
      <h1 className="text-3xl font-bold tracking-tight">About CHI Compass</h1>
      <p>
        CHI Compass is an accessible, energy-aware companion for the ACM CHI conference. It helps you plan a day that fits your energy and
        access needs, understand how CHI works if you are new, discover sessions outside your usual topics, and connect with people who
        share your interests.
      </p>

      <section aria-labelledby="privacy" className="space-y-3">
        <h2 id="privacy" className="text-2xl font-bold">
          Privacy
        </h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>No accounts, no tracking, no analytics, no cookies.</li>
          <li>Your plan, interests, needs and card are stored only in your browser (localStorage). To remove them, clear this site’s data in your browser settings.</li>
          <li>
            Interest cards are encoded in the part of the link after <code>#</code>, which browsers never send to a server.
          </li>
          <li>
            The Compass assistant&apos;s app commands run on your device. Voice input and voice-message transcripts use Whisper, an open speech
            model run on the CHI Compass server itself: your recording goes only there, is written down, and is not kept. No browser maker or
            commercial service hears it.
          </li>
          <li>
            Sync to another device works without an account: your data is compressed into the part of the link after <code>#</code>, which
            is never sent to a server. Anyone with that link can see your plan and card, so share it only with yourself.
          </li>
          <li>The organizer dashboard is a demonstration that runs on generated (synthetic) attendees. It contains no real personal data.</li>
        </ul>
      </section>

      <section aria-labelledby="a11y" className="space-y-3">
        <h2 id="a11y" className="text-2xl font-bold">
          Accessibility statement
        </h2>
        <p>We aim to meet WCAG 2.2 level AA. Features:</p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Atkinson Hyperlegible typeface, designed for low-vision readers.</li>
          <li>Text size up to 150%, high-contrast mode, dark mode, reading-friendly spacing, and reduced motion.</li>
          <li>Full keyboard support, a skip link, visible focus, and touch targets of at least 44 × 44 px.</li>
          <li>Semantic headings and landmarks, labeled controls and live status messages for screen readers.</li>
          <li>Information is never shown by color alone.</li>
          <li>Plain-language one-sentence summaries before full abstracts.</li>
          <li>Energy, crowd and standing estimates for every session, so you can plan around fatigue and sensory load.</li>
        </ul>
        <p>
          Known limitations: energy and crowd levels are estimates based on session type and room size, and summaries are the first
          sentence of each abstract. If something does not work for you, please open an issue on our code repository.
        </p>
      </section>

      <section aria-labelledby="data" className="space-y-3">
        <h2 id="data" className="text-2xl font-bold">
          Data & credits
        </h2>
        <p>
          Program data © ACM CHI, licensed under{" "}
          <a className="text-primary underline" href="https://creativecommons.org/licenses/by-nc-sa/4.0/">
            CC BY-NC-SA 4.0
          </a>
          , provided by the CHI Digital Experience Competition. Topics are assigned automatically from titles, session names and
          abstracts.
        </p>
        <p>Built with Next.js, React, Tailwind CSS, Zustand, Recharts, qrcode.react and @yudiel/react-qr-scanner. Open source under the MIT license.</p>
        <details open id="photo-credits" className="scroll-mt-24 rounded-xl border p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-bold">Photo credits ({Object.keys(PHOTOS).length} photos from Wikimedia Commons)</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {Object.entries(PHOTOS).map(([key, ph]) => (
              <li key={key}>
                <a className="text-primary underline" href={ph.source}>
                  {key.replace(/^.*\//, "").replace(/-/g, " ")}
                </a>{" "}
                by {ph.artist}, {ph.licenseUrl ? <a className="underline" href={ph.licenseUrl}>{ph.license}</a> : ph.license}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">Photos are resized for the web; otherwise unchanged.</p>
        </details>
      </section>
    </div>
  );
}
