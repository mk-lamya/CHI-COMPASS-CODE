import { promises as fs } from "node:fs";
import path from "node:path";
import { normName } from "./people-search";
import { programme } from "./agent/tools";

/** The authors and keynote speakers of the CHI program (public/data/people.json), on the server. */
type Person = { id: number; n: string; i?: string };
let cache: Promise<{ names: Set<string>; norm: Set<string>; byId: Map<number, string>; inst: Map<number, string>; byName: Map<string, number[]> }> | null = null;
function load() {
  cache ??= fs
    .readFile(/*turbopackIgnore: true*/ path.join(process.cwd(), "public", "data", "people.json"), "utf8")
    .then((t) => {
      const list = JSON.parse(t) as Person[];
      const byName = new Map<string, number[]>();
      for (const x of list) byName.set(x.n, [...(byName.get(x.n) ?? []), x.id]);
      return { names: new Set(byName.keys()), norm: new Set([...byName.keys()].map(normName)), byId: new Map(list.map((x) => [x.id, x.n])), inst: new Map(list.map((x) => [x.id, x.i ?? ""])), byName };
    });
  cache.catch(() => (cache = null));
  return cache;
}
/** Is this exactly the name of a CHI author or keynote speaker? */
export const isChiName = async (name: string) => (await load()).names.has(name);
/** Is this a program name, whatever the accents, capitals and spacing? */
export const looksLikeChiName = async (name: string) => (await load()).norm.has(normName(name));
/** Every institution the program gives this person (their own, and on their papers when nobody shares the name). */
export async function institutionsOf(id: number): Promise<string[]> {
  const { byId, inst, byName } = await load();
  const name = byId.get(id);
  if (!name) return [];
  const out = new Set([inst.get(id) ?? ""]);
  if (byName.get(name)?.length === 1) for (const c of (await programme()).contents) for (const a of c.a) if (a.startsWith(name + "|")) out.add(a.slice(name.length + 1));
  out.delete("");
  return [...out];
}
export const personName = async (id: number) => (await load()).byId.get(id) ?? null;
/** The person id if it exists and has exactly this name; otherwise the only person with the name, if there is just one. */
export async function personFor(name: string, id?: unknown): Promise<number | null> {
  const { byId, byName } = await load();
  if (typeof id === "number" && byId.get(id) === name) return id;
  const same = byName.get(name) ?? [];
  return same.length === 1 ? same[0] : null;
}
