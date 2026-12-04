"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair, ArrowLeft, ArrowRight, BatteryFull, BatteryLow, BatteryMedium, Coffee, Compass, DoorOpen,
  Droplets, Hand, MessageCircleQuestion, ShieldCheck, Sprout, VolumeX, Wand2, type LucideIcon,
} from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useApp } from "@/lib/store";
import { autoPlan, topicCounts } from "@/lib/recommend";
import { KIND_LABEL, traits, type Kind, ENERGY_BUDGET } from "@/lib/energy";
import { EnergyTable } from "@/components/energy-ui";
import { KIND_STYLE } from "@/lib/kind-style";
import { useHydrated } from "@/components/providers";
import { Btn, Loading, Segmented, TopicPicker } from "@/components/ui-bits";
import { cn } from "@/lib/utils";
import { Photo, venueKey } from "@/components/photo";
import { SessionTypePicker } from "@/components/session-types";
import { CardFields, cardMissing } from "@/components/card-fields";
import { ChiDay } from "@/components/chi-day";
import { DiscoverTopics } from "@/components/discover-topics";
import { AccessNeeds } from "@/components/access-needs";
import { WelcomeMessage } from "@/components/welcome-message";

const KIND_SHORT: Partial<Record<Kind, string>> = {
  talks: "Short talks by theme. Slip in or out between them.",
  keynote: "Big talks for everyone. Busy at start and end.",
  workshop: "Small and hands-on. Often calmer.",
  posters: "Walk around and chat. Crowded, on your feet.",
  social: "Meet-ups and panels. Easiest way to meet people.",
};

const TIPS: { icon: LucideIcon; text: string }[] = [
  { icon: Armchair, text: "Skipping sessions to rest is normal" },
  { icon: DoorOpen, text: "Leaving between talks is fine" },
  { icon: MessageCircleQuestion, text: "Keep questions short" },
  { icon: Hand, text: "Say hi to speakers after talks" },
  { icon: VolumeX, text: "Quiet rooms exist. Use them" },
  { icon: Droplets, text: "Water, snacks, repeat" },
];

const STEPS = ["Welcome", "Session types", "A day at CHI", "Your interests", "Your pace", "Your profile"];

export default function Start() {
  const { data: p, error } = useProgramme();
  const ready = useHydrated();
  const app = useApp();
  // Rendering waits for hydration, so reading the hash here cannot cause a hydration mismatch.
  const [step, setStep] = useState(() => {
    if (typeof window === "undefined") return 0;
    return ({ "#interests": 3, "#card": 5, "#profile": 5 } as Record<string, number>)[window.location.hash] ?? 0;
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const [welcome, setWelcome] = useState<number[] | null>(null);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const kindCounts = useMemo(() => {
    if (!p) return {} as Record<Kind, number>;
    const c = {} as Record<Kind, number>;
    p.sessions.forEach((s) => {
      const k = traits(s, p).kind;
      c[k] = (c[k] ?? 0) + 1;
    });
    return c;
  }, [p]);
  const counts = useMemo(() => (p ? topicCounts(p) : {}), [p]);

  if (!p || !ready) return <Loading error={error} />;

  // People who have been before skip the two introduction steps (session types, a day at CHI)
  const skips = app.firstTimer === false;

  const finish = () => {
    const firstDay = p.days[0];
    const plan = autoPlan(firstDay, app.interests, app.needs, p, app.discover);
    const keep = app.saved.filter((id) => {
      const s = p.sessionById.get(id);
      return s && p.dayOf(s.st) !== firstDay;
    });
    app.setSaved([...keep, ...plan.ids]);
    app.set({ onboarded: true });
    setWelcome(plan.ids);
  };

  // After the last step: a personal welcome instead of going straight to the plan
  if (welcome) return <WelcomeMessage p={p} planned={welcome} />;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <nav aria-label="Guide progress" className="mb-8">
        <ol className="flex gap-2">
          {STEPS.map((label, i) => (
            <li key={label} className="flex-1">
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={i === step ? "step" : undefined}
                className="group block min-h-11 w-full rounded-md py-1 text-left"
              >
                <span className={cn("block h-2 rounded-full transition-colors group-hover:opacity-80", i <= step ? "bg-primary" : "bg-muted group-hover:bg-primary/40")} aria-hidden />
                <span aria-hidden className={cn("mt-2 hidden text-xs font-medium group-hover:underline md:block", i === step ? "text-foreground" : "text-muted-foreground")}>{label}</span>
                <span className="sr-only">
                  Step {i + 1}: {label}
                  {i === step ? " (current step)" : i < step ? " (done)" : ""}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <h1 ref={heading} tabIndex={-1} className="mb-6 text-3xl font-bold tracking-tight outline-none md:text-4xl">
        {STEPS[step]}
      </h1>

      {step === 0 && (
        <div className="space-y-8">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Photo id={venueKey(p.meta.location)} alt={`The conference venue, ${p.meta.location}`} eager imgClassName="aspect-[16/7]" className="border-b pb-1" />
            <p className="p-4 text-lg">
              This is where it happens: <strong>{p.meta.location}</strong>. Around <strong>4,000 people</strong>, <strong>{p.sessions.length} sessions</strong> over{" "}
              <strong>{p.days.length} days</strong>.
            </p>
          </div>
          <Segmented
            legend="Is this your first CHI?"
            value={app.firstTimer === null ? "unset" : app.firstTimer ? "yes" : "no"}
            onChange={(v) => app.set({ firstTimer: v === "yes" })}
            options={[
              { value: "yes", label: "First time", icon: Sprout },
              { value: "no", label: "Been before", icon: Compass },
            ]}
          />
          <p role="status" className="text-muted-foreground">
            {app.firstTimer === false
              ? "Welcome back. We’ll skip the introduction and go straight to your interests."
              : app.firstTimer
                ? "Welcome! The next two steps explain the session types and what a day at CHI is like."
                : "If it’s your first time, we’ll explain how CHI works. If not, we’ll skip that part."}
          </p>
        </div>
      )}

      {step === 1 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(KIND_SHORT) as Kind[]).map((k) => {
            const st = KIND_STYLE[k];
            return (
              <li key={k} className="flex gap-4 rounded-2xl border bg-card p-5">
                <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl", st.chip)} aria-hidden>
                  <st.icon className="size-6" />
                </span>
                <div>
                  <h2 className="font-bold">
                    {KIND_LABEL[k]} <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{kindCounts[k] ?? 0}</span>
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{KIND_SHORT[k]}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {step === 2 && (
        <div className="space-y-8">
          <ChiDay p={p} />
          <div>
            <h2 className="mb-3 text-xl font-bold">Unwritten rules</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TIPS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 rounded-2xl border bg-card p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
                    <Icon className="size-5" />
                  </span>
                  <span className="font-medium">{text}</span>
                </li>
              ))}
            </ul>
          </div>
          {p.meta.a11yFaq && (
            <a href={p.meta.a11yFaq} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline">
              Official accessibility info <ArrowRight aria-hidden className="size-4" />
              <span className="sr-only">(opens in new tab)</span>
            </a>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <p role="status" className="inline-flex rounded-full bg-muted px-3 py-1 font-medium">
            {app.interests.length} selected · 3–6 works well
          </p>
          <TopicPicker topics={p.topics} selected={app.interests} onToggle={app.toggleInterest} counts={counts} collapsedCount={9} />
          <DiscoverTopics topics={p.topics} counts={counts} />
        </div>
      )}

      {step === 4 && (
        <div className="space-y-8">
          <section aria-labelledby="points-h" className="space-y-4 rounded-2xl border bg-card p-5">
            <div>
              <h2 id="points-h" className="text-xl font-bold">
                How energy works
              </h2>
              <p className="mt-1 text-muted-foreground">Every session uses 1, 2 or 3 energy, depending only on its type. Pick how much you have a day, and we’ll plan within it.</p>
            </div>
            <EnergyTable />
            <p className="rounded-xl bg-muted p-3 text-sm">
              <strong>Example:</strong> one keynote (1), two paper sessions (2 + 2) and a coffee break (0) use 5. That fits a Medium day ({ENERGY_BUDGET.medium}).
            </p>
          </section>
          <Segmented
            legend="Your daily energy"
            value={app.needs.energy}
            onChange={(energy) => app.setNeeds({ energy })}
            options={[
              { value: "low", label: "Low", hint: `${ENERGY_BUDGET.low} a day · about 2 paper sessions`, icon: BatteryLow },
              { value: "medium", label: "Medium", hint: `${ENERGY_BUDGET.medium} a day · about 3 paper sessions`, icon: BatteryMedium },
              { value: "high", label: "High", hint: `${ENERGY_BUDGET.high} a day · about 4 paper sessions`, icon: BatteryFull },
            ]}
          />
          <SessionTypePicker p={p} value={app.needs.kinds} onChange={(kinds) => app.setNeeds({ kinds })} />
          <Segmented
            legend="Rest break after"
            value={app.needs.breakEvery}
            onChange={(breakEvery) => app.setNeeds({ breakEvery })}
            options={[
              { value: 1, label: "Every session", icon: Coffee },
              { value: 2, label: "Every 2", icon: Coffee },
              { value: 3, label: "Every 3", icon: Coffee },
            ]}
          />
        </div>
      )}

      {step === 5 && (
        <div className="space-y-6">
          <p className="rounded-xl border bg-card p-4">
            Your profile is how people at CHI see you in <strong>Connect</strong>. Live Q&amp;A, meetups, meeting requests and chats open once it has
            your full name (authors confirm it’s them) and how you like to connect. Your interests are already on it. You can change it any time in Settings.
          </p>
          <CardFields topics={p.topics} idPrefix="start-" withTopics={false} />
          <AccessNeeds />
          <label className="flex cursor-pointer items-start gap-4 rounded-2xl border-2 border-primary/40 bg-primary/5 p-5">
            <input
              type="checkbox"
              checked={!!app.consentAt}
              onChange={(e) => app.set({ consentAt: e.target.checked ? Date.now() : null })}
              aria-describedby="consent-more"
              className="mt-1 size-6 shrink-0"
            />
            <span className="space-y-1">
              <span className="flex items-center gap-2 font-bold">
                <ShieldCheck aria-hidden className="size-5 shrink-0 text-primary" /> Use what I entered to personalize my CHI
              </span>
              <span id="consent-more" className="block text-sm text-muted-foreground">
                CHI Compass uses your interests, pace, session types, profile and access needs to recommend sessions and people, build your plan, and
                make your days at CHI easier and more enjoyable. It all stays on this device unless you use a feature that shares it, and you can change
                or delete it any time in Settings.
              </span>
            </span>
          </label>
        </div>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-3">
        {step > 0 && (
          <Btn variant="outline" onClick={() => setStep(skips && step === 3 ? 0 : step - 1)} className="rounded-full">
            <ArrowLeft aria-hidden className="size-5" /> Back
          </Btn>
        )}
        {step < STEPS.length - 1 ? (
          <Btn onClick={() => setStep(skips && step === 0 ? 3 : step + 1)} className="rounded-full px-6">
            Continue <ArrowRight aria-hidden className="size-5" />
          </Btn>
        ) : (
          <Btn onClick={finish} disabled={app.interests.length === 0 || !app.consentAt} className="rounded-full px-6">
            <Wand2 aria-hidden className="size-5" /> Build my first day
          </Btn>
        )}
        {step === STEPS.length - 1 && app.interests.length === 0 && <p className="text-sm text-muted-foreground">Pick an interest first.</p>}
        {step === STEPS.length - 1 && app.interests.length > 0 && !app.consentAt && (
          <p className="text-sm text-muted-foreground">Check the box above so we can use your answers to build your day.</p>
        )}
        {step === STEPS.length - 1 && app.interests.length > 0 && cardMissing(app.card).length > 0 && (
          <p className="text-sm text-muted-foreground">You can finish your profile later in Settings. Still needed: {cardMissing(app.card).join(", ")}.</p>
        )}
      </div>
    </div>
  );
}
