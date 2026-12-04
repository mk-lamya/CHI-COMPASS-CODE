"use client";
import { create } from "zustand";
import type { AppStyle, Features } from "./shared-settings";

/**
 * Each step points the bot at an element marked with data-tour="<target>" on a page.
 * `when` hides steps for optional features the organisers have not turned on; `text` can depend on the app design.
 * Steps whose element is not on the page (e.g. no interests picked yet) are skipped automatically.
 */
export type TourStep = { path: string; target: string; title: string; text: string | ((style: AppStyle) => string); when?: (f: Features, o: { homeLayout: string }) => boolean };

export const TOUR_STEPS: TourStep[] = [
  { path: "/", target: "hero", title: "Hi, I'm {name}!", text: "I'll show you around CHI Compass. It takes about two minutes, and you can skip any time." },
  { path: "/", target: "features", title: "New this year", text: "These cards take you to the extras the organizers have opened for you: meeting your community and exploring the city together.", when: (f) => f.community || f.researchMatch || f.directory || f.outings },
  { path: "/", target: "shortcuts", title: "Your shortcuts", text: "Jump to your plan, explore sessions, your profile, or the first-timer guide.", when: (_f, o) => o.homeLayout === "banner" },
  { path: "/", target: "energy", title: "Your energy ring", text: "This shows how much of your daily energy your planned sessions use. Stay inside the ring to avoid burnout." },
  { path: "/plan", target: "build", title: "Build my day", text: "Tap here and I'll pick sessions that match your interests and fit your energy, with rest breaks." },
  { path: "/plan", target: "timeline", title: "Your timeline", text: "Planned sessions appear here in order. Breaks and time clashes are marked for you." },
  { path: "/explore", target: "explore-tabs", title: "Explore", text: "Get surprise sessions outside your bubble, stepping stones into new topics, or search everything." },
  {
    path: "/community",
    target: "community-map",
    title: "Meet your community",
    text: "Your interest map, in 3D: one sphere per interest, with the people closest to your work inside. Drag to rotate, switch to the flat 2D map if you prefer, and tap a person for their paper and profile.",
    when: (f) => f.community,
  },
  {
    path: "/community",
    target: "community-tabs",
    title: "Research match and directory",
    text: "Describe what you work on and I'll find the closest papers and who wrote them. Or search everyone by name, university, country or region.",
    when: (f) => f.researchMatch || f.directory,
  },
  { path: "/outings", target: "outings-intro", title: "Explore the city together", text: "Going to see the sights? Offer an outing to a historic place, or join someone else's. Your contact note is only shown to your group.", when: (f) => f.outings },
  { path: "/outings", target: "outings-places", title: "Places worth a visit", text: "Landmarks near the conference, with visit times and step-free access. Tap “Plan a visit” to start a group.", when: (f) => f.outings },
  { path: "/card", target: "qr", title: "Your profile", text: "Show this QR code to people you meet. They'll see your topics and how you like to connect. Nothing is uploaded." },
  { path: "/settings", target: "display", title: "Make it yours", text: "Bigger text, high contrast, dark mode, reduced motion and easier reading spacing." },
  { path: "/settings", target: "sync", title: "Use it on all your devices", text: "Copy your plan, profile and settings to your phone or laptop with a QR code. No account needed, and nothing is uploaded." },
  { path: "/", target: "quick-report", title: "Something wrong?", text: "Room too full, too cold, or no captions? Use this button to tell the organizers right away, or to rate your day.", when: (f) => f.reportIssue || f.feedback },
  { path: "/", target: "assistant-btn", title: "Questions? Ask Compass", text: "Tap this button any time to chat with Compass, the app’s assistant, or talk to it. Enjoy CHI! – {name}" },
];

/** The steps for the features that are on, with their text for the current design. */
export const stepsFor = (f: Features, style: AppStyle, homeLayout = "banner", name = "Compass") =>
  TOUR_STEPS.filter((s) => !s.when || s.when(f, { homeLayout })).map((s) => {
    const text = typeof s.text === "function" ? s.text(style) : s.text;
    // "{name}" is the chosen guide's name; Compass signing off as itself would read oddly, so drop the signature then
    return { ...s, title: s.title.replaceAll("{name}", name), text: (name === "Compass" ? text.replace(" – {name}", "") : text).replaceAll("{name}", name) };
  });

type TourState = { active: boolean; index: number; start: () => void; stop: () => void; go: (i: number) => void };

export const useTour = create<TourState>()((set) => ({
  active: false,
  index: 0,
  start: () => set({ active: true, index: 0 }),
  stop: () => set({ active: false }),
  // Going past the last step is handled by the Tour component (it knows how many steps are on)
  go: (i) => set(i < 0 ? { active: false } : { index: i }),
}));
