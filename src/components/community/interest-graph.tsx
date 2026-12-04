"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Maximize2, Minus, Plus, RotateCcw, UserRound, X } from "lucide-react";
import type { Topic } from "@/lib/types";

/** A person on the map. `paper` and `profile` make the node useful for presenters; `href` jumps to an attendee's card. */
export type GraphPerson = {
  key: string;
  name: string;
  topics: string[];
  kind: "attendee" | "presenter";
  score: number;
  sub?: string;
  paper?: { title: string; url: string | null };
  /** this person's own profile page (presenters) */
  self?: string;
  /** the first author of their paper, when that is someone else */
  profile?: string;
  href?: string;
};

type Pt = { x: number; y: number };
type View = { x: number; y: number; k: number }; // centre of the view and zoom factor

/** Cluster colours from the CHI 2027 palette; initials use --cl-ink so they keep 4.5:1 in light and dark. */
const PALETTE = Array.from({ length: 8 }, (_, i) => `var(--cl-${i})`); // globals.css: deep in light mode, light in dark mode
const SP = 30; // spacing between people inside a cluster
export const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w[0] ?? ""))
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Interest map, organised in clusters: one cluster per interest, around "You".
 * Everyone sits in the cluster of the interest they share most with you.
 * Zoom (buttons, wheel, pinch), drag the background to move, drag a person or a cluster label to rearrange,
 * and select a person for their paper and profile. Keyboard: Tab to a person, Enter to select, arrow keys to move.
 * The same people are listed as text below the map.
 */
export function InterestGraph({ me, people, topics, controls }: { me: string[]; people: GraphPerson[]; topics: Topic[]; controls?: React.ReactNode }) {
  const layout = useMemo(() => clusterLayout(me, people, topics), [me, people, topics]);

  const { clusters, nodes, b } = layout;
  const home: View = { x: b.x + b.w / 2, y: b.y + b.h / 2, k: 1 };
  const [viewState, setView] = useState<View | null>(null);
  const view = viewState ?? home;
  const [nodePos, setNodePos] = useState<Record<string, Pt>>({});
  const [clusterOff, setClusterOff] = useState<Record<string, Pt>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ mode: "pan" | "node" | "cluster" | "pinch"; id: string; start: Pt; from: Pt; view: View; dist: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, Pt>());

  const off = (id: string) => clusterOff[id] ?? { x: 0, y: 0 };
  const centre = (cl: (typeof clusters)[number]) => ({ x: cl.c.x + off(cl.id).x, y: cl.c.y + off(cl.id).y });
  const pos = (n: (typeof nodes)[number]) => nodePos[n.key] ?? { x: n.base.x + off(n.cluster).x, y: n.base.y + off(n.cluster).y };
  const sel = nodes.find((n) => n.key === picked) ?? null;
  const s = 1 / Math.sqrt(view.k); // marks shrink a little as you zoom…
  // Text is sized in screen pixels: t = map units per screen pixel
  const t = box.w ? Math.max(b.w / view.k / box.w, b.h / view.k / box.h) : 1 / view.k;
  const nodePx = (13 * s) / t; // a person's radius on screen
  const gapPx = SP / t; // space between neighbours on screen

  const clamp = (v: View): View => {
    const k = Math.min(6, Math.max(1, v.k)), hw = b.w / k / 2, hh = b.h / k / 2;
    return { k, x: Math.min(b.x + b.w - hw, Math.max(b.x + hw, v.x)), y: Math.min(b.y + b.h - hh, Math.max(b.y + hh, v.y)) };
  };
  const zoom = (f: number, at?: Pt) =>
    setView((cur) => {
      const v = cur ?? home, k = Math.min(6, Math.max(1, v.k * f)), p = at ?? v;
      return clamp({ k, x: p.x + (v.x - p.x) * (v.k / k), y: p.y + (v.y - p.y) * (v.k / k) });
    });
  const focusCluster = (cl: (typeof clusters)[number]) => {
    const c = centre(cl);
    setView(clamp({ ...c, k: Math.min(6, b.w / (2 * cl.r + 140), b.h / (2 * cl.r + 140)) }));
  };
  /** Map units per screen pixel (the SVG keeps its aspect ratio, so the tighter side decides). */
  const unitsPerPx = (el: SVGSVGElement | null, v: View, bb: typeof b) => {
    const r = el?.getBoundingClientRect();
    return r && r.width && r.height ? Math.max(bb.w / v.k / r.width, bb.h / v.k / r.height) : 1;
  };
  const perPx = () => unitsPerPx(svg.current, view, b);

  // Mouse-wheel zoom: a non-passive listener so the page doesn't scroll as well
  const live = useRef({ view, b, zoom, unitsPerPx });
  useEffect(() => {
    live.current = { view, b, zoom, unitsPerPx };
  });
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { view: v, b: bb, zoom: z, unitsPerPx: upp } = live.current, r = el.getBoundingClientRect(), u = upp(el, v, bb);
      z(e.deltaY < 0 ? 1.2 : 1 / 1.2, { x: v.x + (e.clientX - r.left - r.width / 2) * u, y: v.y + (e.clientY - r.top - r.height / 2) * u });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    const pts = [...pointers.current.values()];
    if (pts.length === 2) {
      drag.current = { mode: "pinch", id: "", start: pts[0], from: pts[0], view, dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), moved: true };
      return;
    }
    const el = (e.target as Element).closest("[data-node],[data-cluster]") as SVGElement | null;
    const start = { x: e.clientX, y: e.clientY };
    if (el?.dataset.node) {
      const n = nodes.find((x) => x.key === el.dataset.node)!;
      drag.current = { mode: "node", id: n.key, start, from: pos(n), view, dist: 0, moved: false };
    } else if (el?.dataset.cluster) drag.current = { mode: "cluster", id: el.dataset.cluster, start, from: off(el.dataset.cluster), view, dist: 0, moved: false };
    else drag.current = { mode: "pan", id: "", start, from: view, view, dist: 0, moved: false };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = drag.current;
    if (!d) return;
    if (d.mode === "pinch") {
      const pts = [...pointers.current.values()];
      if (pts.length === 2) setView(clamp({ ...d.view, k: d.view.k * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / d.dist) }));
      return;
    }
    const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return; // still a tap
    d.moved = true;
    const u = perPx();
    if (d.mode === "node") setNodePos((p) => ({ ...p, [d.id]: { x: d.from.x + dx * u, y: d.from.y + dy * u } }));
    else if (d.mode === "cluster") setClusterOff((o) => ({ ...o, [d.id]: { x: d.from.x + dx * u, y: d.from.y + dy * u } }));
    else setView(clamp({ ...d.view, x: d.view.x - dx * u, y: d.view.y - dy * u }));
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    if (pointers.current.size) return;
    drag.current = null;
    if (!d || d.moved) return;
    if (d.mode === "node") setPicked((cur) => (cur === d.id ? null : d.id));
    else if (d.mode === "cluster") focusCluster(clusters.find((c) => c.id === d.id)!);
    else setPicked(null);
  };
  const keyNode = (e: React.KeyboardEvent, n: (typeof nodes)[number]) => {
    const step = 14 / Math.sqrt(view.k);
    const mv = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
    if (mv) {
      e.preventDefault();
      const p = pos(n);
      setNodePos((o) => ({ ...o, [n.key]: { x: p.x + mv[0], y: p.y + mv[1] } }));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setPicked(picked === n.key ? null : n.key);
    }
  };

  const btn = "inline-flex size-11 items-center justify-center rounded-full border bg-card shadow-sm hover:bg-muted disabled:opacity-50";
  const selCluster = sel && clusters.find((c) => c.id === sel.cluster);
  const alsoShared = sel ? sel.topics.filter((tp) => tp !== sel.cluster && me.includes(tp)).map((tp) => topics.find((x) => x.id === tp)?.label).filter(Boolean) : [];
  return (
    <figure className="relative overflow-hidden rounded-3xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2" role="group" aria-label="Map controls">
        <span aria-live="polite" className="basis-full px-1 text-sm font-medium text-muted-foreground sm:mr-auto sm:basis-auto">
          {clusters.length} interest clusters · {nodes.length} people · zoom {Math.round(view.k * 100)}%
        </span>
        {controls}
        <button type="button" className={btn} onClick={() => zoom(1.5)} aria-label="Zoom in" disabled={view.k >= 6}>
          <Plus aria-hidden className="size-5" />
        </button>
        <button type="button" className={btn} onClick={() => zoom(1 / 1.5)} aria-label="Zoom out" disabled={view.k <= 1}>
          <Minus aria-hidden className="size-5" />
        </button>
        <button type="button" className={btn} onClick={() => setView(null)} aria-label="Show the whole map">
          <Maximize2 aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-bold shadow-sm hover:bg-muted"
          onClick={() => (setNodePos({}), setClusterOff({}), setView(null), setPicked(null))}
        >
          <RotateCcw aria-hidden className="size-4" /> Reset layout
        </button>
      </div>

      <svg
        ref={svg}
        viewBox={`${view.x - b.w / view.k / 2} ${view.y - b.h / view.k / 2} ${b.w / view.k} ${b.h / view.k}`}
        aria-labelledby="graph-title graph-desc"
        className="block h-auto max-h-[78vh] w-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <title id="graph-title">Interest map in clusters</title>
        <desc id="graph-desc">
          {`You are in the center. Around you are ${clusters.length} clusters, one per interest: ${clusters.map((c) => `${c.label} (${c.members.length})`).join(", ")}. Select a person for their paper and profile; use the arrow keys to move them. The same people are listed below the map.`}
        </desc>
        <defs>
          <pattern id="map-dots" width={24} height={24} patternUnits="userSpaceOnUse">
            <circle cx={2} cy={2} r={1.2} fill="currentColor" opacity={0.12} />
          </pattern>
          <radialGradient id="you-grad" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.75} />
            <stop offset="100%" stopColor="var(--primary)" />
          </radialGradient>
          <filter id="node-shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx={0} dy={1.5} stdDeviation={1.6} floodColor="#000" floodOpacity={0.25} />
          </filter>
        </defs>
        <rect x={b.x - b.w} y={b.y - b.h} width={b.w * 3} height={b.h * 3} fill="url(#map-dots)" />

        {/* You → clusters: curved links, thicker for bigger clusters */}
        {clusters.map((cl) => {
          const c = centre(cl), mx = c.x / 2 - c.y * 0.18, my = c.y / 2 + c.x * 0.18;
          return <path key={"l" + cl.id} d={`M0 0 Q${mx} ${my} ${c.x} ${c.y}`} fill="none" stroke={cl.color} strokeOpacity={cl.mine ? 0.55 : 0.3} strokeWidth={Math.min(10, 2.5 + cl.members.length * 0.35) * s} strokeDasharray={cl.mine ? undefined : `${8 * s} ${6 * s}`} strokeLinecap="round" />;
        })}

        {/* Cluster areas */}
        {clusters.map((cl) => {
          const c = centre(cl);
          return (
            <g key={"a" + cl.id}>
              <circle cx={c.x} cy={c.y} r={cl.r} fill={cl.color} fillOpacity={0.08} stroke={cl.color} strokeOpacity={0.4} strokeWidth={1.5 * s} strokeDasharray={`${6 * s} ${5 * s}`} />
              {nodes
                .filter((n) => n.cluster === cl.id)
                .map((n) => {
                  const q = pos(n);
                  return <line key={n.key} x1={c.x} y1={c.y} x2={q.x} y2={q.y} stroke={cl.color} strokeOpacity={0.18} strokeWidth={1.2 * s} />;
                })}
            </g>
          );
        })}

        {/* The selected person's other shared interests */}
        {sel &&
          clusters
            .filter((cl) => cl.id !== sel.cluster && sel.topics.includes(cl.id))
            .map((cl) => {
              const q = pos(sel), c = centre(cl);
              return <path key={"s" + cl.id} d={`M${q.x} ${q.y} Q${(q.x + c.x) / 2 + (c.y - q.y) * 0.2} ${(q.y + c.y) / 2 - (c.x - q.x) * 0.2} ${c.x} ${c.y}`} fill="none" stroke={cl.color} strokeWidth={2.5 * s} strokeDasharray={`${5 * s} ${4 * s}`} />;
            })}

        {/* People */}
        {nodes.map((n) => {
          const q = pos(n), on = sel?.key === n.key, r = (n.rank < 3 ? 15 : 13) * s;
          const named = on || !!nodePos[n.key] || gapPx >= 52 || (n.rank < 3 && gapPx >= 32);
          return (
            <g
              key={n.key}
              data-node={n.key}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${n.name}, ${n.kind}${n.sub ? `, ${n.sub}` : ""}. In the ${clusters.find((c) => c.id === n.cluster)?.label} cluster.`}
              opacity={sel && !on ? 0.55 : 1}
              className="cursor-pointer"
              onKeyDown={(e) => keyNode(e, n)}
            >
              {on && <circle cx={q.x} cy={q.y} r={r + 7 * s} fill="none" stroke="var(--foreground)" strokeWidth={2.5 * s} />}
              {n.kind === "presenter" ? (
                <circle cx={q.x} cy={q.y} r={r} fill={n.color} stroke="var(--card)" strokeWidth={2.5 * s} filter="url(#node-shadow)" />
              ) : (
                <circle cx={q.x} cy={q.y} r={r} fill="var(--card)" stroke={n.color} strokeWidth={4 * s} filter="url(#node-shadow)" />
              )}
              <text x={q.x} y={q.y + r * 0.27} textAnchor="middle" fontSize={r * 0.75} fontWeight={800} fill={n.kind === "presenter" ? "var(--cl-ink)" : "currentColor"} pointerEvents="none">
                {nodePx >= 8 && initials(n.name)}
              </text>
              {named && (
                <text x={q.x} y={q.y + r + 13 * t} textAnchor="middle" fontSize={12 * t} fontWeight={700} fill="currentColor" paintOrder="stroke" stroke="var(--card)" strokeWidth={4 * t} strokeLinejoin="round" pointerEvents="none">
                  {n.name.length > 22 ? n.name.slice(0, 21) + "…" : n.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Cluster labels: drag to move the whole cluster, click to zoom in */}
        {clusters.map((cl) => {
          const c = centre(cl), text = `${cl.label.length > 26 ? cl.label.slice(0, 25) + "…" : cl.label} · ${cl.members.length}`;
          const tt = Math.min(t, (2.1 * cl.r) / (text.length * 7.6 + 30)), w = (text.length * 7.6 + 30) * tt, h = 30 * tt;
          return (
            <g
              key={"t" + cl.id}
              data-cluster={cl.id}
              role="button"
              tabIndex={0}
              aria-label={`${cl.label} cluster, ${cl.members.length} people${cl.mine ? ", one of your interests" : ""}. Zoom in`}
              className="cursor-move"
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), focusCluster(cl))}
            >
              <rect x={c.x - w / 2} y={c.y - cl.r - h / 2} width={w} height={h} rx={h / 2} fill={cl.mine ? cl.color : "var(--card)"} stroke={cl.color} strokeWidth={2 * tt} filter="url(#node-shadow)" />
              <text x={c.x} y={c.y - cl.r + 4.8 * tt} textAnchor="middle" fontSize={13.5 * tt} fontWeight={800} fill={cl.mine ? "var(--cl-ink)" : "currentColor"} pointerEvents="none">
                {text}
              </text>
            </g>
          );
        })}

        {/* You */}
        <circle cx={0} cy={0} r={46 * s} fill="var(--primary)" opacity={0.15} />
        <circle cx={0} cy={0} r={34 * s} fill="url(#you-grad)" stroke="var(--card)" strokeWidth={4 * s} filter="url(#node-shadow)" />
        <text x={0} y={5 * s} textAnchor="middle" fontSize={15 * s} fontWeight={800} fill="var(--primary-foreground)" pointerEvents="none">
          You
        </text>
      </svg>

      {sel && <PersonCard sel={sel} cluster={selCluster} also={alsoShared as string[]} onClose={() => setPicked(null)} />}

      <figcaption className="space-y-3 border-t px-4 py-3">
        <div role="group" aria-label="Jump to a cluster" className="flex flex-wrap gap-2">
          {clusters.map((cl) => (
            <button key={cl.id} type="button" onClick={() => focusCluster(cl)} className="inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-medium hover:bg-muted">
              <span aria-hidden className="size-3 rounded-full" style={{ background: cl.color }} />
              {cl.label} <span className="text-muted-foreground">{cl.members.length}</span>
            </button>
          ))}
        </div>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-3.5 rounded-full border-[3px] border-foreground/60 bg-card" /> Attendee (ring)
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-3.5 rounded-full bg-foreground/60" /> Presenter (filled)
          </span>
          <span>Solid links: your interests. Drag people or cluster labels to rearrange; scroll or pinch to zoom.</span>
        </p>
      </figcaption>
    </figure>
  );
}

export type ClusterLayout = ReturnType<typeof clusterLayout>;
export type ClusterNode = ClusterLayout["nodes"][number];
export type Cluster = ClusterLayout["clusters"][number];

/** One cluster per interest (the attendee's first), each person in the interest they share most; 2D positions. */
export function clusterLayout(me: string[], people: GraphPerson[], topics: Topic[]) {
  const count = new Map<string, number>();
  people.forEach((p) => p.topics.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)));
  const known = (t: string) => topics.some((x) => x.id === t);
  const hubIds = [
    ...me.filter((t) => known(t) && count.get(t)),
    ...[...count.entries()].filter(([t, n]) => n >= 2 && !me.includes(t) && known(t)).sort((a, b) => b[1] - a[1]).map(([t]) => t),
  ].slice(0, 8);
  const groups = new Map<string, GraphPerson[]>(hubIds.map((h) => [h, []]));
  for (const p of people) {
    const c = p.topics.find((t) => me.includes(t) && groups.has(t)) ?? p.topics.find((t) => groups.has(t));
    if (c) groups.get(c)!.push(p);
  }
  const clusters = hubIds
    .filter((id) => groups.get(id)!.length)
    .map((id, i) => {
      const members = groups.get(id)!.sort((a, b) => b.score - a.score);
      return { id, label: topics.find((t) => t.id === id)!.label, mine: me.includes(id), color: PALETTE[i % PALETTE.length], members, r: SP * Math.sqrt(members.length) + 40, c: { x: 0, y: 0 } };
    });
  // Ring of clusters around "You", wide enough that neighbours never overlap
  const m = clusters.length;
  const maxr = Math.max(0, ...clusters.map((c) => c.r));
  let R = maxr + 120;
  if (m > 1) clusters.forEach((c, i) => (R = Math.max(R, (c.r + clusters[(i + 1) % m].r + 50) / (2 * Math.sin(Math.PI / m)))));
  clusters.forEach((c, i) => {
    const a = (i / Math.max(1, m)) * Math.PI * 2 - Math.PI / 2;
    c.c = { x: R * Math.cos(a), y: R * Math.sin(a) };
  });
  // People inside a cluster: sunflower spiral, closest matches in the middle
  const nodes = clusters.flatMap((cl) =>
    cl.members.map((p, i) => {
      const rad = SP * Math.sqrt(i + 0.5), ang = i * 2.39996 + hash(cl.id) * 6.28;
      return { ...p, cluster: cl.id, color: cl.color, rank: i, base: { x: cl.c.x + rad * Math.cos(ang), y: cl.c.y + rad * Math.sin(ang) } };
    })
  );
  const pad = 80;
  const xs = clusters.flatMap((c) => [c.c.x - c.r, c.c.x + c.r]).concat([-60, 60]);
  const ys = clusters.flatMap((c) => [c.c.y - c.r - 30, c.c.y + c.r]).concat([-60, 60]);
  const b = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  return { clusters, nodes, b };
}

/** The card shown when a person on the map is selected (2D and 3D). */
export function PersonCard({ sel, cluster, also, onClose }: { sel: ClusterNode; cluster: Cluster | null | undefined; also: string[]; onClose: () => void }) {
  return (
    <div role="region" aria-label={`About ${sel.name}`} className="absolute bottom-28 left-3 z-10 w-[min(22rem,calc(100%-1.5rem))] space-y-2 rounded-2xl border bg-card p-4 shadow-xl">
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
            style={sel.kind === "presenter" ? { background: sel.color, color: "var(--cl-ink)" } : { border: `4px solid ${sel.color}` }}
          >
            {initials(sel.name)}
          </span>
          <p className="flex-1">
            <span className="block text-lg leading-tight font-bold">{sel.name}</span>
            <span className="block text-sm text-muted-foreground">
              {sel.kind === "attendee" ? "Attendee" : "Presenter"}
              {sel.sub ? ` · ${sel.sub}` : ""}
            </span>
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="-m-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-muted">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {cluster && (
          <p className="text-sm">
            <span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-full align-middle" style={{ background: cluster.color }} />
            <b>{cluster.label}</b>
            {also.length > 0 && ` · also ${also.join(", ")}`}
          </p>
        )}
        {sel.paper && <p className="text-sm">“{sel.paper.title}”</p>}
        <div className="flex flex-wrap gap-2">
          {sel.paper?.url && (
            <a href={sel.paper.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 font-bold text-primary-foreground">
              <ExternalLink aria-hidden className="size-4" /> Open paper<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {sel.self && (
            <Link href={sel.self} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-4 font-bold text-primary">
              <UserRound aria-hidden className="size-4" /> {sel.name.split(" ")[0]}’s profile
              <span className="sr-only"> ({sel.name})</span>
            </Link>
          )}
          {sel.profile && (
            <Link href={sel.profile} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 font-bold hover:bg-muted">
              <UserRound aria-hidden className="size-4" /> First author’s profile
            </Link>
          )}
          {sel.href && (
            <a href={sel.href} onClick={onClose} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-primary px-4 font-bold text-primary">
              <UserRound aria-hidden className="size-4" /> See their card
            </a>
          )}
        </div>
      </div>
  );
}
