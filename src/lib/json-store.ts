import type { ObjectId } from "mongodb";
import { db, serialFor } from "./db";

/**
 * A list of records kept in one MongoDB collection (one document per record). The collection is named after the
 * old JSON file ("players.json" → "players"), so the API is unchanged: read() the list, or update() it in one step.
 * update() writes back only what changed: new records are inserted, changed ones replaced, removed ones deleted.
 */
type Row = { _id: ObjectId; _i: number };
export function jsonStore<T>(file: string) {
  const name = file.replace(/.json$/, "");
  const col = async () => (await db()).collection(name);

  async function load() {
    const docs = (await (await col()).find({}).sort({ _i: 1 }).toArray()) as unknown as (T & Row)[];
    return docs.map(({ _id, _i, ...rest }) => ({ _id, _i, item: rest as unknown as T, json: JSON.stringify(rest) }));
  }

  async function read(): Promise<T[]> {
    return (await load()).map((d) => d.item);
  }

  /** Read, change and save the list in one serialised step. */
  function update<R>(fn: (list: T[]) => R | Promise<R>) {
    return serialFor(name, async () => {
      const before = await load();
      const ids = new Map(before.map((d) => [d.item, d]));
      const list = before.map((d) => d.item);
      const result = await fn(list);
      const ops: object[] = [];
      const kept = new Set<unknown>();
      list.forEach((item, i) => {
        const old = ids.get(item);
        const doc = { ...(JSON.parse(JSON.stringify(item ?? null)) as object), _i: i };
        if (!old) ops.push({ insertOne: { document: doc } });
        else {
          kept.add(old._id);
          if (old.json !== JSON.stringify(item) || old._i !== i) ops.push({ replaceOne: { filter: { _id: old._id }, replacement: doc } });
        }
      });
      const gone = before.filter((d) => !kept.has(d._id)).map((d) => d._id);
      if (gone.length) ops.push({ deleteMany: { filter: { _id: { $in: gone } } } });
      if (ops.length) await (await col()).bulkWrite(ops as never, { ordered: true });
      return result;
    });
  }

  /** Replaces the whole list (used by stores that keep their own write queue). */
  const replaceAll = (next: T[]) => update((list) => void list.splice(0, list.length, ...next));

  return { read, update, replaceAll };
}

/** Simple per-key rate limit for anonymous attendee posts (per server instance). */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) return true;
  list.push(now);
  hits.set(key, list);
  return false;
}

export const clientIp = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
export const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
