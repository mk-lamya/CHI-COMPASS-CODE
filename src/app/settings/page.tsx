"use client";
import { useEffect } from "react";
import Link from "next/link";
import { ArrowRightLeft, BatteryMedium, Bell, Bot, Eye, Footprints, Map as MapIcon, Palette, Settings2, Shapes, SunMoon, Type } from "lucide-react";
import { APP_DESIGNS, type AppStyle } from "@/lib/shared-settings";

const designLabel = (s: AppStyle) => APP_DESIGNS.find((d) => d.value === s)?.label ?? "Compass";
import { useProgramme } from "@/lib/programme";
import { useAdmin, useApp } from "@/lib/store";
import { ENERGY_BUDGET } from "@/lib/energy";
import { useHydrated } from "@/components/providers";
import { Btn, Disclosure, Loading, PageTitle, Segmented, Toggle } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { AccentPicker, SurfacePicker } from "@/components/accent-picker";
import { GUIDES, GuideAvatar, guideName } from "@/components/tour-guides";
import { useTour } from "@/lib/tour";
import { SessionTypePicker, kindsRecap } from "@/components/session-types";
import { NotificationSettings } from "@/components/notifications";
import { DeleteMyData } from "@/components/delete-my-data";
import { ProfileBox } from "@/components/profile-box";

export default function Settings() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const app = useApp();
  const palettesEnabled = useAdmin((s) => s.palettesEnabled);
  const sharedStyle = useAdmin((s) => s.appStyle);
  const loaded = !!p && ready;
  // ?focus=pace (from My plan): scroll to "Pace & comfort", open it and move focus there
  useEffect(() => {
    if (!loaded || new URLSearchParams(window.location.search).get("focus") !== "pace") return;
    const h = document.getElementById("needs-h");
    const box = h?.parentElement?.querySelector("details");
    if (box) box.open = true;
    h?.setAttribute("tabindex", "-1");
    h?.scrollIntoView({ block: "start" });
    h?.focus({ preventScroll: true });
  }, [loaded]);
  if (!p || !ready) return <Loading error={error} />;
  const { prefs, needs, setPrefs, setNeeds } = app;

  return (
    <div className="space-y-10">
      <PageTitle title="Settings" intro="Saved on this device only." icon={Settings2} />
      <div>
        <PageBanner id="tab-settings" alt="A laptop and a cup of coffee on a wooden desk" />
        <ProfileBox />
      </div>

      <div className="grid items-start gap-10 xl:grid-cols-2">
      <section aria-labelledby="display-h" className="space-y-4" data-tour="display">
        <h2 id="display-h" className="inline-flex items-center gap-2 text-2xl font-bold">
          <Eye aria-hidden className="size-6 text-primary" /> Display & reading
        </h2>
        <Disclosure
          title="Text size and colors"
          icon={Type}
          recap={`${({ 1: "Default", 1.15: "Large", 1.3: "Larger", 1.5: "Largest" } as Record<number, string>)[prefs.textScale]} text · ${({ system: "Match my device", light: "Light", dark: "Dark" } as Record<string, string>)[prefs.theme]}`}
        >
        <Segmented
          legend="Text size"
          value={prefs.textScale}
          onChange={(textScale) => setPrefs({ textScale })}
          options={[
            { value: 1, label: "Default" },
            { value: 1.15, label: "Large" },
            { value: 1.3, label: "Larger" },
            { value: 1.5, label: "Largest" },
          ]}
        />
        <Segmented
          legend="Color theme"
          value={prefs.theme}
          onChange={(theme) => setPrefs({ theme })}
          options={[
            { value: "system", label: "Match my device" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
        </Disclosure>
        <Disclosure title="App design" icon={Palette} recap={designLabel(prefs.appStyle ?? sharedStyle)}>
          <p className="text-sm text-muted-foreground">
            The look of the whole app: typefaces, shapes, colors and navigation. Your choice is saved on this device only. Text size,
            contrast and light or dark mode keep your settings above.
          </p>
          <Segmented
            legend="App design"
            value={prefs.appStyle ?? sharedStyle}
            onChange={(appStyle) => setPrefs({ appStyle })}
            options={APP_DESIGNS}
          />
        </Disclosure>
        <Disclosure
          title="Reading and motion"
          icon={SunMoon}
          recap={
            [prefs.contrast && "High contrast", prefs.reduceMotion && "Reduced motion", prefs.spacing && "Reading spacing", prefs.plain && "Plain language", prefs.clock24 ? "24-hour clock" : "12-hour clock"].filter(Boolean).join(" · ")
          }
        >
        <div className="space-y-2">
          <Toggle label="High contrast" hint="Pure black and white with stronger borders and underlined links." checked={prefs.contrast} onChange={(contrast) => setPrefs({ contrast })} />
          <Toggle label="Reduce motion" hint="Turns off animations and transitions." checked={prefs.reduceMotion} onChange={(reduceMotion) => setPrefs({ reduceMotion })} />
          <Toggle label="Reading-friendly spacing" hint="Wider letter, word and line spacing. Can help with dyslexia." checked={prefs.spacing} onChange={(spacing) => setPrefs({ spacing })} />
          <Toggle label="Plain-language summaries first" hint="Shows a one-sentence version before each abstract." checked={prefs.plain} onChange={(plain) => setPrefs({ plain })} />
          <Toggle label="24-hour clock" checked={prefs.clock24} onChange={(clock24) => setPrefs({ clock24 })} />
        </div>
        </Disclosure>
        <Disclosure title="Tour guide" icon={Bot} recap={guideName(GUIDES.some((g) => g.id === prefs.tourGuide) ? prefs.tourGuide : undefined)}>
        <fieldset className="space-y-3" data-tour="guide">
          <legend className="sr-only">Tour guide</legend>
          <p className="text-sm text-muted-foreground">Who shows you around when you take the tour. Pick the one you like; it changes only how the tour looks.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {GUIDES.map((g) => (
              <label
                key={g.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]"
              >
                <input type="radio" name="tour-guide" checked={(GUIDES.some((x) => x.id === prefs.tourGuide) ? prefs.tourGuide : "navigator") === g.id} onChange={() => setPrefs({ tourGuide: g.id })} className="size-5 shrink-0 accent-[var(--primary)]" />
                <GuideAvatar id={g.id} className="size-14 shrink-0 shadow-sm ring-2" />
                <span>
                  <span className="block font-medium">{g.name}</span>
                  <span className="block text-sm text-muted-foreground">{g.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <Btn variant="outline" onClick={() => useTour.getState().start()}>
            <MapIcon aria-hidden className="size-5" /> Take the tour
          </Btn>
        </fieldset>
        </Disclosure>
      </section>

      <section aria-labelledby="needs-h" className="space-y-4">
        <h2 id="needs-h" className="inline-flex scroll-mt-24 items-center gap-2 text-2xl font-bold">
          <BatteryMedium aria-hidden className="size-6 text-primary" /> Pace & comfort
        </h2>
        <Disclosure
          title="Energy and breaks"
          icon={BatteryMedium}
          recap={`${({ low: "Low", medium: "Medium", high: "High" } as Record<string, string>)[needs.energy]} energy · break after ${needs.breakEvery === 1 ? "every session" : `every ${needs.breakEvery} sessions`}`}
        >
        <Segmented
          legend="Daily energy"
          value={needs.energy}
          onChange={(energy) => setNeeds({ energy })}
          options={[
            { value: "low", label: "Low", hint: `${ENERGY_BUDGET.low} energy a day` },
            { value: "medium", label: "Medium", hint: `${ENERGY_BUDGET.medium} energy a day` },
            { value: "high", label: "High", hint: `${ENERGY_BUDGET.high} energy a day` },
          ]}
        />
        <Segmented
          legend="Add a rest break after"
          value={needs.breakEvery}
          onChange={(breakEvery) => setNeeds({ breakEvery })}
          options={[
            { value: 1, label: "Every session" },
            { value: 2, label: "Every 2 sessions" },
            { value: 3, label: "Every 3 sessions" },
          ]}
        />
        </Disclosure>
        <Disclosure
          title="Comfort"
          icon={Footprints}
          recap={[needs.avoidCrowds && "Avoid crowds", needs.avoidStanding && "Avoid standing"].filter(Boolean).join(" · ") || "No sessions avoided"}
        >
        <div className="space-y-2">
        <Toggle label="Avoid crowded, loud sessions" hint="Build my day and suggestions leave them out (keynotes stay)." checked={needs.avoidCrowds} onChange={(avoidCrowds) => setNeeds({ avoidCrowds })} />
        <Toggle label="Avoid sessions where you stand or walk" hint="Build my day and suggestions leave out posters and demos." checked={needs.avoidStanding} onChange={(avoidStanding) => setNeeds({ avoidStanding })} />
        </div>
        </Disclosure>
        <Disclosure title="Session types" icon={Shapes} recap={kindsRecap(needs.kinds)}>
          <SessionTypePicker p={p} value={needs.kinds} onChange={(kinds) => setNeeds({ kinds })} />
        </Disclosure>
        <Disclosure title="Notifications" icon={Bell} recap="Organizer announcements on this device">
          <NotificationSettings />
        </Disclosure>
      </section>

      </div>

      {palettesEnabled && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <SurfacePicker />
          <AccentPicker />
        </div>
      )}

      <section aria-labelledby="data-h" className="max-w-3xl space-y-3 rounded-xl border-2 p-4">
        <h2 id="data-h" className="text-2xl font-bold">
          My data
        </h2>
        <p>Your plan, interests, profile and settings are stored in this browser. What you do in Connect (points, questions, meetups, meeting requests, chats, outings) is kept on the CHI Compass server, linked only to a random key on this device. Your access needs are sent only if you choose to share them, anonymously. You can delete all of it at any time.</p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/sync"
            data-tour="sync"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary bg-primary/5 px-5 font-bold text-primary hover:bg-primary/10"
          >
            <ArrowRightLeft aria-hidden className="size-5" /> Sync to another device
          </Link>
          <DeleteMyData />
        </div>
      </section>
    </div>
  );
}
