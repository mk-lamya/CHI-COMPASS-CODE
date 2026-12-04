"use client";
import { useEffect, useState, createContext, useContext } from "react";
import { useAdmin, useApp, useAppStyle } from "@/lib/store";
import { SettingsSync } from "@/components/settings-sync";
import { IdentitySync } from "@/components/identity-sync";
import { AccessSync } from "@/components/access-sync";

const Hydrated = createContext(false);
/** True once on-device preferences are loaded; render user-specific UI only after this. */
export const useHydrated = () => useContext(Hydrated);

export function Providers({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const prefs = useApp((s) => s.prefs);
  const palettesEnabled = useAdmin((s) => s.palettesEnabled);
  const appStyle = useAppStyle();

  // The app design (see globals.css, html[data-style]): the attendee's own choice in Settings, otherwise the organizers'
  useEffect(() => {
    document.documentElement.dataset.style = appStyle;
  }, [appStyle]);

  useEffect(() => {
    Promise.all([useApp.persist.rehydrate(), useAdmin.persist.rehydrate()]).finally(() => setReady(true));
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    el.style.fontSize = `${prefs.textScale * 100}%`;
    el.dataset.contrast = prefs.contrast ? "on" : "off";
    el.dataset.motion = prefs.reduceMotion ? "reduce" : "auto";
    el.dataset.spacing = prefs.spacing ? "on" : "off";
    // Custom colours apply only while organisers allow the palettes; otherwise the defaults are used
    if (palettesEnabled && prefs.accent) el.style.setProperty("--dark-accent", prefs.accent);
    else el.style.removeProperty("--dark-accent");
    if (palettesEnabled && prefs.surface) el.style.setProperty("--surface", prefs.surface);
    else el.style.removeProperty("--surface");
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => el.classList.toggle("dark", prefs.theme === "dark" || (prefs.theme === "system" && mq.matches));
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [prefs, palettesEnabled]);

  return (
    <Hydrated.Provider value={ready}>
      {/* After the on-device cache loads, follow the organisers' shared settings from the server */}
      {ready && <SettingsSync />}
      {ready && <IdentitySync />}
      {ready && <AccessSync />}
      {children}
    </Hydrated.Provider>
  );
}
