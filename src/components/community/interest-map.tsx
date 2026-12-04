"use client";
import { useState } from "react";
import { Box, Map as MapIcon } from "lucide-react";
import type { Topic } from "@/lib/types";
import { cn } from "@/lib/utils";
import { InterestGraph, type GraphPerson } from "./interest-graph";
import { InterestGraph3D } from "./interest-graph-3d";

/**
 * The community interest map, with a switch between a rotatable 3D view and the flat map in every app design.
 * It opens in 3D; the attendee can switch to the flat map at any time.
 */
export function InterestMap(props: { me: string[]; people: GraphPerson[]; topics: Topic[] }) {
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const opt = (m: "3d" | "2d", label: string, Icon: typeof Box) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => setMode(m)}
      className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold", mode === m ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
    >
      <Icon aria-hidden className="size-4" /> {label}
    </button>
  );
  const controls = (
    <fieldset className="inline-flex gap-1 rounded-full border bg-card p-1">
      <legend className="sr-only">Map view</legend>
      {opt("3d", "3D view", Box)}
      {opt("2d", "2D map", MapIcon)}
    </fieldset>
  );
  return <div data-tour="community-map">{mode === "3d" ? <InterestGraph3D {...props} controls={controls} /> : <InterestGraph {...props} controls={controls} />}</div>;
}
