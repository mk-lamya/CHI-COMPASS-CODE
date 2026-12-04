"use client";
import { useEffect, useState } from "react";

/** A CHI presenter from the public programme: n=name, i=institution, ci=city, co=country, c=content ids, tp=topics. */
export type Presenter = { id: number; n: string; i: string; ci: string; co: string; c: number[]; tp: string[] };

let cache: Presenter[] | null = null;
let pending: Promise<Presenter[]> | null = null;

export function loadPeople() {
  pending ??= fetch("/data/people.json")
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load the people list (${r.status})`);
      return r.json() as Promise<Presenter[]>;
    })
    .then((p) => (cache = p))
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}

/** Loads the presenters list only when a page needs it (about 1.3 MB). */
export function usePeople(enabled = true) {
  const [data, setData] = useState<Presenter[] | null>(cache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || data) return;
    loadPeople().then(setData, (e: Error) => setError(e.message));
  }, [enabled, data]);
  return { data, error };
}
