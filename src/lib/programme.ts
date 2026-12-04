"use client";
import { useEffect, useState } from "react";
import type { Programme } from "./types";
import { index, type Indexed } from "./programme-index";

export type { Indexed };

let cache: Indexed | null = null;
let pending: Promise<Indexed> | null = null;

export function loadProgramme(): Promise<Indexed> {
  pending ??= fetch("/data/programme.json")
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load program (${r.status})`);
      return r.json();
    })
    .then((p: Programme) => (cache = index(p)))
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}

export function useProgramme() {
  const [data, setData] = useState<Indexed | null>(cache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (data) return;
    loadProgramme().then(setData, (e: Error) => setError(e.message));
  }, [data]);
  return { data, error };
}
