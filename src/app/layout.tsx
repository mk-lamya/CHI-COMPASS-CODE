import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Atkinson_Hyperlegible, Fraunces, Nunito, Outfit } from "next/font/google";
import { CompassLogo } from "@/components/compass-logo";
import "./globals.css";
import { Providers } from "@/components/providers";
import { BottomNav, TopNav } from "@/components/site-nav";
import { AnnouncementBanner } from "@/components/announcements";
import { ThemeToggle } from "@/components/theme-toggle";
import { Assistant } from "@/components/assistant";
import { Tour } from "@/components/tour";
import { FeatureFooterLinks } from "@/components/feature-links";
import { QuickReport } from "@/components/quick-report";

// Atkinson Hyperlegible: designed by the Braille Institute for low-vision readers.
const font = Atkinson_Hyperlegible({ variable: "--font-sans", subsets: ["latin", "latin-ext"], weight: ["400", "700"] });
// Heading faces for the organiser-selectable app designs (body text stays Atkinson Hyperlegible in every design)
const serif = Fraunces({ variable: "--font-serif", subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"] });
const rounded = Nunito({ variable: "--font-rounded", subsets: ["latin", "latin-ext"], weight: ["700", "800"] });
const geometric = Outfit({ variable: "--font-geometric", subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "CHI Compass", template: "%s · CHI Compass" },
  description: "An accessible, energy-aware companion for CHI: plan at your pace, find your people, and step outside your bubble.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-512.png" },
};

export const viewport: Viewport = {
  // Draw edge to edge on notched / Dynamic Island iPhones; the header and tab bar pad themselves with the safe-area insets
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-US" data-style="compass" className={`${font.variable} ${serif.variable} ${rounded.variable} ${geometric.variable} h-full antialiased`} suppressHydrationWarning>
      {/* suppressHydrationWarning: browser extensions (e.g. ColorZilla's cz-shortcut-listen) inject body attributes before React loads */}
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <Providers>
          <a href="#main" className="skip-link rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground">
            Skip to main content
          </a>
          <header data-ui="header" className="sticky top-0 z-40 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
            <div data-ui="header-inner" className="flex w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 py-2">
              <Link href="/" data-ui="logo" className="inline-flex min-h-11 items-center gap-2 text-lg font-bold">
                <CompassLogo className="size-7 text-primary" />
                CHI Compass
              </Link>
              <div data-ui="header-actions" className="flex items-center gap-2">
                <TopNav />
                <ThemeToggle />
              </div>
            </div>
          </header>
          <AnnouncementBanner />
          <main id="main" data-ui="main" tabIndex={-1} className="w-full flex-1 px-4 sm:px-6 lg:px-10 pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none md:pb-16">
            {children}
          </main>
          <footer data-ui="footer" className="border-t pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
            <div className="flex w-full flex-wrap gap-x-6 gap-y-2 px-4 sm:px-6 lg:px-10 py-6 text-sm text-muted-foreground">
              <p>Program data © ACM CHI, licensed under CC BY-NC-SA 4.0.</p>
              <Link className="underline" href="/start">First-timer guide</Link>
              <Link className="underline" href="/about">About, privacy & accessibility</Link>
              <Link className="underline" href="/about#photo-credits">Photo credits</Link>
              <FeatureFooterLinks />
            </div>
          </footer>
          <BottomNav />
          <QuickReport />
          <Assistant />
          <Tour />
        </Providers>
      </body>
    </html>
  );
}
