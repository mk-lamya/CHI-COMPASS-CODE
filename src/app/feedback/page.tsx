"use client";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageSquareHeart, Pencil, Star } from "lucide-react";
import { useProgramme } from "@/lib/programme";
import { useAdmin } from "@/lib/store";
import { useHydrated } from "@/components/providers";
import { Btn, DayPicker, Loading, PageTitle, Segmented } from "@/components/ui-bits";
import { PageBanner } from "@/components/photo";
import { LIKED, OVERALL } from "@/lib/issues";
import { fmtDay } from "@/lib/format";
import { cn } from "@/lib/utils";

const KEY = "chi-compass-feedback-key"; // random, private to this device: lets it edit its own anonymous answers
const readKey = () => {
  try {
    const k = localStorage.getItem(KEY);
    if (k) return k;
    const n = crypto.randomUUID() + crypto.randomUUID();
    localStorage.setItem(KEY, n);
    return n;
  } catch {
    return crypto.randomUUID() + crypto.randomUUID();
  }
};

type Answer = { day: string; rating: number; pace: "too-much" | "right" | "too-little"; liked: string[]; comment: string; recommend?: number; access?: number; at: number; updatedAt?: number };
type Draft = Omit<Answer, "day" | "at" | "updatedAt">;
const EMPTY: Draft = { rating: 0, pace: "right", liked: [], comment: "" };
const PACE = { "too-much": "Too much", right: "About right", "too-little": "Too little" } as const;

/** A row of 1–n choices as radio buttons (stars or plain numbers). */
function Scale({ legend, value, onChange, from = 1, to = 5, stars, low, high }: { legend: string; value?: number; onChange: (n: number) => void; from?: number; to?: number; stars?: boolean; low?: string; high?: string }) {
  const name = legend.replace(/\W+/g, "-");
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
          <label key={n} className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 px-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]">
            <input type="radio" name={name} className="sr-only" checked={value === n} onChange={() => onChange(n)} />
            {stars && <Star aria-hidden className={cn("size-5", value != null && n <= value ? "fill-[#f4b32b] text-[var(--accent-foreground)]" : "text-muted-foreground")} />}
            <span className="font-bold">{n}</span>
            {n === from && low && <span className="sr-only">, {low}</span>}
            {n === to && high && <span className="sr-only">, {high}</span>}
          </label>
        ))}
      </div>
      {(low || high) && (
        <p aria-hidden className="mt-1 flex max-w-md justify-between text-sm text-muted-foreground">
          <span>{low}</span>
          <span>{high}</span>
        </p>
      )}
    </fieldset>
  );
}

/** Anonymous feedback for each conference day and for the conference overall. Answers can be edited. */
export default function FeedbackPage() {
  const ready = useHydrated();
  const enabled = useAdmin((s) => s.features?.feedback);
  const { data: p, error } = useProgramme();
  const [key, setKey] = useState(""); // created in the browser after load (never during the prerender)
  const [mode, setMode] = useState<"day" | "overall">("day");
  const [day, setDay] = useState<string | null>(null);
  const [mine, setMine] = useState<Answer[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // which day (or "overall") is being edited
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [now, setNow] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!key) return;
    try {
      const r = await fetch("/api/feedback", { cache: "no-store", headers: { "x-feedback-key": key } });
      setMine(r.ok ? await r.json() : []);
    } catch {
      setMine([]);
    }
  }, [key]);
  useEffect(() => {
    // Device key, clock and "#overall" (link from the Report or feedback menu), after the prerender
    const t = setTimeout(() => (setKey(readKey()), setNow(Date.now()), window.location.hash === "#overall" && setMode("overall")), 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  if (!ready || (!p && !error)) return <Loading error={error} />;
  if (!enabled)
    return (
      <div className="page-in w-full">
        <PageTitle title="Feedback" icon={MessageSquareHeart} />
        <p className="rounded-xl border bg-card p-5">Feedback is not open right now. The organizers will open it at the end of each conference day.</p>
      </div>
    );

  const today = now ? p!.dayOf(now) : "";
  const target = mode === "overall" ? OVERALL : day ?? (p!.days.includes(today) ? today : p!.days[0]);
  const answer = mine?.find((a) => a.day === target);
  const showForm = !answer || editing === target;
  const label = target === OVERALL ? "the conference overall" : fmtDay(target, "long");

  const startEdit = () => {
    if (!answer) return;
    setDraft({ rating: answer.rating, pace: answer.pace, liked: answer.liked, comment: answer.comment, recommend: answer.recommend, access: answer.access });
    setEditing(target);
    setStatus("");
  };
  const switchTo = (fn: () => void) => {
    fn();
    setEditing(null);
    setDraft(EMPTY);
    setStatus("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.rating) return setStatus("Choose a rating from 1 to 5 stars.");
    setBusy(true);
    setStatus(answer ? "Saving your changes…" : "Sending…");
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json", "x-feedback-key": key }, body: JSON.stringify({ ...draft, day: target }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Could not send your feedback.");
      setMine((m) => [...(m ?? []).filter((a) => a.day !== target), j]);
      setStatus(answer ? "Your changes are saved." : "");
      setEditing(null);
      setDraft(EMPTY);
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-in w-full">
      <PageTitle title="Feedback" intro="A couple of minutes, anonymous. The organizers read every answer. You can change your answers later." icon={MessageSquareHeart} />
      <PageBanner id="tab-feedback" alt="Someone typing on a phone next to a laptop and a coffee" />
      <div role="group" aria-label="What to give feedback on" className="mb-5 flex flex-wrap gap-2">
        {(
          [
            ["day", "A conference day"],
            ["overall", "The whole conference"],
          ] as const
        ).map(([m, l]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => switchTo(() => setMode(m))}
            className={cn("min-h-11 rounded-lg border px-4 font-medium", mode === m ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {l}
          </button>
        ))}
      </div>
      {mode === "day" && <DayPicker days={p!.days} value={target} onChange={(v) => switchTo(() => setDay(v))} />}

      {mine === null ? (
        <p className="text-muted-foreground">Loading your answers…</p>
      ) : !showForm && answer ? (
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <p className="flex items-start gap-3">
            <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0 text-[var(--ok)]" />
            <span>
              <span className="block font-bold">Thanks, your feedback for {label} is in.</span>
              <span className="text-sm text-muted-foreground">{answer.updatedAt ? `Last changed ${new Date(answer.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : `Sent ${new Date(answer.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`}</span>
            </span>
          </p>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="font-bold">Rating</dt>
            <dd>{answer.rating} of 5</dd>
            {target !== OVERALL && (
              <>
                <dt className="font-bold">Pace</dt>
                <dd>{PACE[answer.pace]}</dd>
              </>
            )}
            {answer.recommend != null && (
              <>
                <dt className="font-bold">Would recommend</dt>
                <dd>{answer.recommend} of 10</dd>
              </>
            )}
            {answer.access != null && (
              <>
                <dt className="font-bold">Accessibility</dt>
                <dd>{answer.access} of 5</dd>
              </>
            )}
            {answer.liked.length > 0 && (
              <>
                <dt className="font-bold">Worked well</dt>
                <dd>{answer.liked.map((l) => LIKED[l]).join(", ")}</dd>
              </>
            )}
            {answer.comment && (
              <>
                <dt className="font-bold">Comment</dt>
                <dd>“{answer.comment}”</dd>
              </>
            )}
          </dl>
          <Btn variant="outline" onClick={startEdit}>
            <Pencil aria-hidden className="size-4" /> Edit my answers
          </Btn>
          <p role="status" className="font-medium empty:hidden">
            {status}
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6 rounded-xl border bg-card p-5">
          {answer && <p className="text-sm font-medium">You are changing your answers for {label}.</p>}
          <Scale legend={target === OVERALL ? "How was CHI for you, overall?" : `How was ${fmtDay(target, "long")}?`} value={draft.rating || undefined} onChange={(rating) => setDraft({ ...draft, rating })} stars low="poor" high="excellent" />
          {target === OVERALL ? (
            <>
              <Scale legend="How likely are you to recommend CHI to a colleague?" value={draft.recommend} onChange={(recommend) => setDraft({ ...draft, recommend })} from={0} to={10} low="Not at all likely" high="Very likely" />
              <Scale legend="How accessible did the conference feel to you?" value={draft.access} onChange={(access) => setDraft({ ...draft, access })} low="Not accessible" high="Fully accessible" />
            </>
          ) : (
            <Segmented
              legend="The pace of the day"
              value={draft.pace}
              onChange={(pace) => setDraft({ ...draft, pace })}
              options={[
                { value: "too-much", label: "Too much" },
                { value: "right", label: "About right" },
                { value: "too-little", label: "Too little" },
              ]}
            />
          )}
          <fieldset>
            <legend className="mb-2 font-bold">What worked well? (optional)</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(LIKED).map(([id, l]) => (
                <label key={id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 px-4 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]">
                  <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={draft.liked.includes(id)} onChange={(e) => setDraft({ ...draft, liked: e.target.checked ? [...draft.liked, id] : draft.liked.filter((x) => x !== id) })} />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="fb-comment" className="mb-1 block font-bold">
              {target === OVERALL ? "What should the next CHI do differently? (optional)" : "Anything to improve tomorrow? (optional)"}
            </label>
            <textarea id="fb-comment" value={draft.comment} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} maxLength={800} rows={4} className="w-full rounded-lg border-2 bg-background p-3" />
            <p className="mt-1 text-sm text-muted-foreground">Please don’t include names or contact details. Nothing identifies you.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" disabled={busy}>
              {answer ? "Save changes" : "Send feedback"}
            </Btn>
            {answer && (
              <Btn type="button" variant="ghost" onClick={() => switchTo(() => {})}>
                Cancel
              </Btn>
            )}
          </div>
          <p role="status" className="font-medium empty:hidden">
            {status}
          </p>
        </form>
      )}
    </div>
  );
}
