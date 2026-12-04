"use client";
import { useEffect, useRef, useState } from "react";

type OrientEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type PermissionAPI = { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * Animated compass logo.
 * - Phones/tablets: the needle keeps pointing north as the device turns (device compass sensor).
 * - Laptops/desktops (no sensor): the needle follows the mouse pointer.
 * - Reduced motion (OS or app setting): the needle stays still.
 * Decorative only (aria-hidden); nothing is stored or sent anywhere.
 */
export function CompassLogo({ className }: { className?: string }) {
  const [deg, setDeg] = useState(45);
  const current = useRef(45);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const reduced = () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
    let hasSensor = false;
    let frame = 0;

    // Rotate along the shortest path so the needle never spins the long way round
    const turnTo = (target: number) => {
      if (reduced()) return;
      const now = ((current.current % 360) + 360) % 360;
      let d = target - now;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      if (Math.abs(d) < 1) return;
      current.current += d;
      setDeg(current.current);
    };

    const onOrient = (e: Event) => {
      const o = e as OrientEvent;
      let heading: number | null = null;
      if (typeof o.webkitCompassHeading === "number") heading = o.webkitCompassHeading; // iOS
      else if ((o.absolute || e.type === "deviceorientationabsolute") && o.alpha != null) heading = 360 - o.alpha; // Android/Chrome
      if (heading == null || Number.isNaN(heading)) return;
      hasSensor = true;
      turnTo(-heading); // needle points to north
    };

    const onPointer = (e: PointerEvent) => {
      if (hasSensor || e.pointerType !== "mouse" || !svg.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = svg.current!.getBoundingClientRect();
        const a = (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI + 90;
        turnTo(a);
      });
    };

    const evt = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    const listen = () => window.addEventListener(evt, onOrient);
    const DOE = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : undefined) as PermissionAPI | undefined;
    // iOS asks for permission, which must come from a tap: ask on the first tap anywhere
    const askOnTap = () => {
      DOE?.requestPermission?.().then((s) => s === "granted" && listen()).catch(() => {});
    };
    listen(); // works right away where no permission is needed (adding the same listener twice is a no-op)
    if (typeof DOE?.requestPermission === "function") window.addEventListener("pointerdown", askOnTap, { once: true });
    window.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(evt, onOrient);
      window.removeEventListener("pointerdown", askOnTap);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  return (
    <svg ref={svg} viewBox="0 0 24 24" aria-hidden className={className} data-testid="compass-logo" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
      <g
        data-needle
        style={{ transform: `rotate(${deg}deg)`, transformOrigin: "12px 12px", transition: "transform 450ms cubic-bezier(.34,1.4,.64,1)" }}
      >
        <polygon points="12,4.2 14.6,12 9.4,12" fill="#d85274" />
        <polygon points="12,19.8 14.6,12 9.4,12" fill="currentColor" />
        <circle cx="12" cy="12" r="1.4" fill="var(--background)" stroke="currentColor" strokeWidth="1" />
      </g>
    </svg>
  );
}
