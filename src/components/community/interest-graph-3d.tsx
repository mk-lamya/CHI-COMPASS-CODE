"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import type { Topic } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clusterLayout, initials, PersonCard, type GraphPerson } from "./interest-graph";

type V3 = { x: number; y: number; z: number };
type Rot = { yaw: number; pitch: number };
const HOME: Rot = { yaw: 0.55, pitch: -0.38 };
/** Zoom range: 0.7× (whole scene) to 12× (close enough to read every name inside a sphere) */
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 12;
const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

/** Evenly spread directions on a sphere (Fibonacci). */
const fib = (i: number, n: number): V3 => {
  const y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return { x: Math.cos(a) * r, y, z: Math.sin(a) * r };
};
const reducedMotion = () =>
  typeof window !== "undefined" && (document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

/**
 * 3D interest map (shown with the Depth design): each interest is a sphere around "You", people sit inside it.
 * Drag to rotate, scroll or pinch to zoom, select a sphere to bring it to the front, select a person for their card.
 * Keyboard: arrow keys rotate, Enter selects. Slow auto-rotation can be paused and never runs with reduced motion.
 */
export function InterestGraph3D({ me, people, topics, controls }: { me: string[]; people: GraphPerson[]; topics: Topic[]; controls?: React.ReactNode }) {
  const L = useMemo(() => {
    const base = clusterLayout(me, people, topics);
    const m = base.clusters.length;
    const clusters = base.clusters.map((cl) => ({ ...cl, br: 22 * Math.cbrt(cl.members.length) + 34, c3: { x: 0, y: 0, z: 0 } as V3 }));
    const maxBr = Math.max(40, ...clusters.map((c) => c.br));
    const R = maxBr * 1.55 + 120 + 14 * m;
    clusters.forEach((cl, i) => {
      if (m <= 4) {
        // A tilted ring: alternate up and down so the spheres never hide behind each other
        const a = (i / m) * Math.PI * 2;
        cl.c3 = { x: R * Math.cos(a), y: (m > 1 ? (i % 2 ? 1 : -1) : 0) * R * 0.28, z: R * Math.sin(a) };
      } else {
        const d = fib(i, m);
        cl.c3 = { x: d.x * R, y: d.y * R * 0.75, z: d.z * R };
      }
    });
    const byId = new Map(clusters.map((c) => [c.id, c]));
    const nodes = base.nodes.map((n) => {
      const cl = byId.get(n.cluster)!, count = cl.members.length;
      const d = fib(n.rank, count), rr = cl.br * 0.82 * Math.cbrt((n.rank + 0.5) / count); // closest matches near the centre
      return { ...n, p3: { x: cl.c3.x + d.x * rr, y: cl.c3.y + d.y * rr, z: cl.c3.z + d.z * rr } };
    });
    return { clusters, nodes, E: R + maxBr + 30, R };
  }, [me, people, topics]);

  const [rot, setRot] = useState<Rot>(HOME);
  const [k, setK] = useState(1);
  const [target, setTarget] = useState<string | null>(null); // the sphere the zoom follows (null = the whole scene)
  const [spin, setSpin] = useState(() => !reducedMotion());
  const [picked, setPicked] = useState<string | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ hit: { kind: "node" | "cluster"; id: string } | null; start: { x: number; y: number }; rot: Rot; k: number; dist: number; moved: boolean } | null>(null);
  const tween = useRef(0);

  // Projection: rotate (yaw, then pitch), then perspective
  const D = L.E * 2.8;
  const proj = (p: V3) => {
    const cy = Math.cos(rot.yaw), sy = Math.sin(rot.yaw), cp = Math.cos(rot.pitch), sp = Math.sin(rot.pitch);
    const x1 = p.x * cy + p.z * sy, z1 = -p.x * sy + p.z * cy;
    const y2 = p.y * cp - z1 * sp, z2 = p.y * sp + z1 * cp;
    const sc = D / (D + z2);
    return { x: x1 * sc, y: y2 * sc, z: z2, sc };
  };
  const depthAlpha = (z: number) => Math.min(1, Math.max(0.3, 0.68 - z / (2 * L.E)));

  const wide = box.w >= 640;
  const S = (2 * L.E * (wide ? 0.95 : 1.15)) / k; // phones: frame the whole ring
  const vbW = S * (wide ? 1.5 : 1), vbH = S;
  const t = box.w ? Math.max(vbW / box.w, vbH / box.h) : 1; // map units per screen pixel
  // Zoom follows a sphere: the view slides from the whole scene (zoom 1) onto the target sphere (zoom 2.5 and closer)
  const tc = target ? L.clusters.find((c) => c.id === target) : undefined;
  const tp = tc ? proj(tc.c3) : { x: 0, y: 0 };
  const follow = Math.min(1, Math.max(0, (k - 1) / 1.5));
  const vcx = tp.x * follow, vcy = tp.y * follow;
  /** The sphere nearest the viewer right now (what zooming in goes towards when nothing is chosen). */
  const frontmost = () => L.clusters.reduce((best, c) => (proj(c.c3).z < proj(best.c3).z ? c : best), L.clusters[0]);
  const zoomBy = (f: number) => {
    setSpin(false);
    if (f > 1 && !target && L.clusters.length) setTarget(frontmost().id);
    const n = clampZoom(k * f);
    setK(n);
    if (n <= 1.05) setTarget(null); // back to the whole scene
  };
  const live = useRef({ zoomBy });
  useEffect(() => {
    live.current = { zoomBy };
  });

  // Size observer, wheel zoom
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      live.current.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => (ro.disconnect(), el.removeEventListener("wheel", onWheel));
  }, []);

  // Gentle auto-rotation until the attendee interacts (pausable; off with reduced motion)
  useEffect(() => {
    if (!spin) return;
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      setRot((r) => ({ ...r, yaw: r.yaw + dt * 0.00012 }));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [spin]);

  /** Turn smoothly (or at once with reduced motion) to a rotation. */
  const turnTo = (to: Rot, zoom?: number) => {
    cancelAnimationFrame(tween.current);
    setSpin(false);
    if (zoom) setK(zoom);
    if (reducedMotion()) return setRot(to);
    const from = rot;
    let t0 = 0;
    // shortest way round
    const dy = ((((to.yaw - from.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const step = (now: number) => {
      if (!t0) t0 = now;
      const p = Math.min(1, (now - t0) / 550), e = 1 - Math.pow(1 - p, 3);
      setRot({ yaw: from.yaw + dy * e, pitch: from.pitch + (to.pitch - from.pitch) * e });
      if (p < 1) tween.current = requestAnimationFrame(step);
    };
    tween.current = requestAnimationFrame(step);
  };
  const face = (cl: { id: string; c3: V3 }) => {
    setTarget(cl.id);
    const c = cl.c3, h = Math.hypot(c.x, c.z) || 1;
    turnTo({ yaw: Math.atan2(c.x, -c.z) + 0.55, pitch: Math.max(-1.2, Math.min(1.2, Math.atan2(-c.y, h) * 0.5 - 0.3)) }, 2.4);
  };
  const nudge = (dyaw: number, dpitch: number) => {
    setSpin(false);
    setRot((r) => ({ yaw: r.yaw + dyaw, pitch: Math.max(-1.4, Math.min(1.4, r.pitch + dpitch)) }));
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    setSpin(false);
    cancelAnimationFrame(tween.current);
    const pts = [...pointers.current.values()];
    const el = (e.target as Element).closest("[data-node],[data-cluster]") as SVGElement | null;
    drag.current = {
      hit: el?.dataset.node ? { kind: "node", id: el.dataset.node } : el?.dataset.cluster ? { kind: "cluster", id: el.dataset.cluster } : null,
      start: { x: e.clientX, y: e.clientY },
      rot,
      k,
      dist: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0,
      moved: pts.length === 2,
    };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = drag.current;
    if (!d) return;
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && d.dist && !target && L.clusters.length) setTarget(frontmost().id);
    if (pts.length === 2 && d.dist) return setK(clampZoom(d.k * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / d.dist)));
    const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setRot({ yaw: d.rot.yaw - dx * 0.009, pitch: Math.max(-1.4, Math.min(1.4, d.rot.pitch + dy * 0.009)) });
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    if (pointers.current.size) return;
    drag.current = null;
    if (!d || d.moved) return;
    if (d.hit?.kind === "node") setPicked((cur) => (cur === d.hit!.id ? null : d.hit!.id));
    else if (d.hit?.kind === "cluster") face(L.clusters.find((c) => c.id === d.hit!.id)!);
    else setPicked(null);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const m = ({ ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] } as Record<string, number[]>)[e.key];
    if (!m) return;
    e.preventDefault();
    nudge(m[0], m[1]);
  };

  // Everything is drawn back to front
  const sel = L.nodes.find((n) => n.key === picked) ?? null;
  const selCluster = sel ? L.clusters.find((c) => c.id === sel.cluster) : null;
  const alsoShared = sel ? (sel.topics.filter((tp) => tp !== sel.cluster && me.includes(tp)).map((tp) => topics.find((x) => x.id === tp)?.label).filter(Boolean) as string[]) : [];
  const you = proj({ x: 0, y: 0, z: 0 });
  const cl2 = L.clusters.map((cl) => ({ cl, p: proj(cl.c3) }));
  const nd2 = L.nodes.map((n) => ({ n, p: proj(n.p3) }));
  const orbit = Array.from({ length: 73 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2, q = proj({ x: L.R * Math.cos(a), y: 0, z: L.R * Math.sin(a) });
    return `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  }).join(" ");
  const grow = 1 / Math.pow(k, 0.7); // marks: grow slower than the space between them
  const nodeR = Math.max(9 * grow, 4.2 * t);
  type Item = { z: number; el: React.ReactNode };
  const items: Item[] = [];

  cl2.forEach(({ cl, p }, i) => {
    items.push({
      z: p.z + cl.br * 0.7,
      el: <circle key={"b" + cl.id} cx={p.x} cy={p.y} r={cl.br * 1.1 * p.sc} fill={`url(#ball-${i})`} stroke={cl.color} strokeOpacity={0.35 * depthAlpha(p.z)} strokeWidth={1.5 * t} />,
    });
    const text = `${cl.label.length > 24 ? cl.label.slice(0, 23) + "…" : cl.label} · ${cl.members.length}`;
    const tt = Math.min(t, (2.8 * cl.br * p.sc) / (text.length * 7.4 + 28));
    const w = (text.length * 7.4 + 28) * tt, h = 28 * tt, y = p.y - cl.br * 1.1 * p.sc - 6 * tt;
    items.push({
      z: p.z - cl.br * 1.2,
      el: (
        <g
          key={"t" + cl.id}
          data-cluster={cl.id}
          role="button"
          tabIndex={0}
          aria-label={`${cl.label} sphere, ${cl.members.length} people${cl.mine ? ", one of your interests" : ""}. Bring to the front`}
          className="cursor-pointer"
          opacity={depthAlpha(p.z) * 0.4 + 0.6}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), face(cl))}
        >
          <rect x={p.x - w / 2} y={y - h / 2} width={w} height={h} rx={h / 2} fill={cl.mine ? cl.color : "var(--card)"} stroke={cl.color} strokeWidth={2 * tt} filter="url(#node-shadow-3d)" />
          <text x={p.x} y={y + 4.6 * tt} textAnchor="middle" fontSize={13 * tt} fontWeight={800} fill={cl.mine ? "var(--cl-ink)" : "currentColor"} pointerEvents="none">
            {text}
          </text>
        </g>
      ),
    });
  });
  nd2.forEach(({ n, p }) => {
    const on = sel?.key === n.key, r = nodeR * p.sc * (n.rank < 3 ? 1.15 : 1), a = depthAlpha(p.z);
    const front = p.z < 0;
    const named = on || (front && (n.rank === 0 || (k >= 1.8 && n.rank < 4) || k >= 4));
    items.push({
      z: p.z,
      el: (
        <g
          key={n.key}
          data-node={n.key}
          role="button"
          tabIndex={0}
          aria-pressed={on}
          aria-label={`${n.name}, ${n.kind}${n.sub ? `, ${n.sub}` : ""}. In the ${selCluster && on ? selCluster.label : L.clusters.find((c) => c.id === n.cluster)?.label} sphere.`}
          className="cursor-pointer"
          opacity={sel && !on ? a * 0.5 : a}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " " ? (e.preventDefault(), setPicked(on ? null : n.key)) : onKey(e))}
        >
          {on && <circle cx={p.x} cy={p.y} r={r + 6 * t} fill="none" stroke="var(--foreground)" strokeWidth={2.5 * t} />}
          {n.kind === "presenter" ? (
            <circle cx={p.x} cy={p.y} r={r} fill={`url(#dot-${L.clusters.findIndex((c) => c.id === n.cluster)})`} stroke="var(--card)" strokeWidth={1.5 * t} />
          ) : (
            <circle cx={p.x} cy={p.y} r={r} fill="var(--card)" stroke={n.color} strokeWidth={3.5 * t} />
          )}
          {r / t >= 11 && (
            <text x={p.x} y={p.y + r * 0.3} textAnchor="middle" fontSize={r * 0.78} fontWeight={800} fill={n.kind === "presenter" ? "var(--cl-ink)" : "currentColor"} pointerEvents="none">
              {initials(n.name)}
            </text>
          )}
          {named && (
            <text x={p.x} y={p.y + r + 13 * t} textAnchor="middle" fontSize={12 * t} fontWeight={700} fill="currentColor" paintOrder="stroke" stroke="var(--card)" strokeWidth={4 * t} strokeLinejoin="round" pointerEvents="none">
              {n.name.length > 22 ? n.name.slice(0, 21) + "…" : n.name}
            </text>
          )}
        </g>
      ),
    });
  });
  items.push({
    z: you.z,
    el: (
      <g key="you" pointerEvents="none">
        <circle cx={you.x} cy={you.y} r={44 * you.sc * grow} fill="var(--primary)" opacity={0.15} />
        <circle cx={you.x} cy={you.y} r={32 * you.sc * grow} fill="url(#you-ball)" />
        <text x={you.x} y={you.y + 5 * t} textAnchor="middle" fontSize={14 * t} fontWeight={800} fill="var(--primary-foreground)">
          You
        </text>
      </g>
    ),
  });
  items.sort((a, b) => b.z - a.z);

  const btn = "inline-flex size-11 items-center justify-center rounded-full border bg-card shadow-sm hover:bg-muted disabled:opacity-50";
  return (
    <figure className="relative overflow-hidden rounded-3xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2" role="group" aria-label="3D map controls">
        <span aria-live="polite" className="basis-full px-1 text-sm font-medium text-muted-foreground sm:mr-auto sm:basis-auto">
          {L.clusters.length} interest spheres · {L.nodes.length} people · zoom {Math.round(k * 100)}%
        </span>
        {controls}
        <button type="button" className={btn} onClick={() => nudge(0.3, 0)} aria-label="Rotate left">
          <ArrowLeft aria-hidden className="size-5" />
        </button>
        <button type="button" className={btn} onClick={() => nudge(-0.3, 0)} aria-label="Rotate right">
          <ArrowRight aria-hidden className="size-5" />
        </button>
        <button type="button" className={cn(btn, "max-sm:hidden")} onClick={() => nudge(0, -0.25)} aria-label="Tilt up">
          <ArrowUp aria-hidden className="size-5" />
        </button>
        <button type="button" className={cn(btn, "max-sm:hidden")} onClick={() => nudge(0, 0.25)} aria-label="Tilt down">
          <ArrowDown aria-hidden className="size-5" />
        </button>
        <button type="button" className={btn} onClick={() => setSpin(!spin)} aria-pressed={spin} aria-label={spin ? "Pause rotation" : "Rotate automatically"}>
          {spin ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
        </button>
        <button type="button" className={btn} onClick={() => zoomBy(1.4)} aria-label="Zoom in" disabled={k >= MAX_ZOOM}>
          <Plus aria-hidden className="size-5" />
        </button>
        <button type="button" className={btn} onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out" disabled={k <= MIN_ZOOM}>
          <Minus aria-hidden className="size-5" />
        </button>
        <button type="button" className={btn} onClick={() => (turnTo(HOME, 1), setTarget(null), setPicked(null))} aria-label="Reset the view">
          <RotateCcw aria-hidden className="size-5" />
        </button>
      </div>

      <svg
        ref={svg}
        viewBox={`${vcx - vbW / 2} ${vcy - vbH / 2} ${vbW} ${vbH}`}
        aria-labelledby="graph3d-title graph3d-desc"
        className="block h-auto max-h-[78vh] w-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <title id="graph3d-title">Interest map in 3D</title>
        <desc id="graph3d-desc">
          {`You are in the center. Around you float ${L.clusters.length} spheres, one per interest: ${L.clusters.map((c) => `${c.label} (${c.members.length})`).join(", ")}. Use the arrow keys to rotate, select a sphere to bring it to the front, select a person for their paper and profile. The same people are listed below the map.`}
        </desc>
        <defs>
          <radialGradient id="space-3d" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.12} />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="you-ball" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.7} />
            <stop offset="100%" stopColor="var(--primary)" />
          </radialGradient>
          {L.clusters.map((cl, i) => (
            <radialGradient key={"g" + cl.id} id={`ball-${i}`} cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor={cl.color} stopOpacity={0.3} />
              <stop offset="65%" stopColor={cl.color} stopOpacity={0.1} />
              <stop offset="100%" stopColor={cl.color} stopOpacity={0.2} />
            </radialGradient>
          ))}
          {L.clusters.map((cl, i) => (
            <radialGradient key={"d" + cl.id} id={`dot-${i}`} cx="35%" cy="30%" r="80%">
              <stop offset="0%" stopColor={cl.color} stopOpacity={0.72} />
              <stop offset="55%" stopColor={cl.color} />
            </radialGradient>
          ))}
          <filter id="node-shadow-3d" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx={0} dy={1.5} stdDeviation={1.6} floodColor="#000" floodOpacity={0.25} />
          </filter>
        </defs>
        <rect x={-vbW} y={-vbH} width={vbW * 2} height={vbH * 2} fill="url(#space-3d)" />
        <path d={orbit} fill="none" stroke="currentColor" strokeOpacity={0.16} strokeWidth={1.5 * t} strokeDasharray={`${6 * t} ${6 * t}`} />
        {/* Links: You to each sphere, each sphere to its people */}
        {cl2.map(({ cl, p }) => (
          <line key={"l" + cl.id} x1={you.x} y1={you.y} x2={p.x} y2={p.y} stroke={cl.color} strokeOpacity={(cl.mine ? 0.55 : 0.3) * depthAlpha(p.z)} strokeWidth={Math.min(8, 2 + cl.members.length * 0.25) * p.sc * Math.max(grow, t * 0.6)} strokeLinecap="round" />
        ))}
        {nd2.map(({ n, p }) => {
          const c = cl2.find((x) => x.cl.id === n.cluster)!.p;
          return <line key={"s" + n.key} x1={c.x} y1={c.y} x2={p.x} y2={p.y} stroke={n.color} strokeOpacity={0.14 * depthAlpha(p.z)} strokeWidth={t} />;
        })}
        {sel &&
          cl2
            .filter(({ cl }) => cl.id !== sel.cluster && sel.topics.includes(cl.id))
            .map(({ cl, p }) => {
              const q = proj(sel.p3);
              return <line key={"x" + cl.id} x1={q.x} y1={q.y} x2={p.x} y2={p.y} stroke={cl.color} strokeWidth={2.5 * t} strokeDasharray={`${5 * t} ${4 * t}`} />;
            })}
        {items.map((i) => i.el)}
      </svg>

      {sel && <PersonCard sel={sel} cluster={selCluster} also={alsoShared} onClose={() => setPicked(null)} />}

      <figcaption className="space-y-3 border-t px-4 py-3">
        <div role="group" aria-label="Bring a sphere to the front" className="flex flex-wrap gap-2">
          {L.clusters.map((cl) => (
            <button key={cl.id} type="button" onClick={() => face(cl)} className="inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-medium hover:bg-muted">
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
          <span>Drag to rotate, scroll or pinch to zoom, tap a sphere to bring it to the front. Nearer people look bigger and brighter.</span>
        </p>
      </figcaption>
    </figure>
  );
}
