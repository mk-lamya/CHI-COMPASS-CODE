import { MongoClient, type Db } from "mongodb";

/**
 * The app's MongoDB database. MONGODB_URI (default: a local server) and MONGODB_DB (default "chi_compass").
 * One client per server process, kept on globalThis so every route bundle shares it (and its write queues).
 */
type G = { __chiDb?: Promise<Db>; __chiQueues?: Map<string, Promise<unknown>> };
const g = globalThis as G;

export function db(): Promise<Db> {
  if (!g.__chiDb) {
    const uri = process.env.MONGODB_URI?.trim() || "mongodb://127.0.0.1:27017";
    g.__chiDb = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
      .connect()
      .then((c) => c.db(process.env.MONGODB_DB?.trim() || "chi_compass"));
    g.__chiDb.catch((e) => {
      console.error(`[db] MongoDB is not reachable: ${(e as Error).message}`);
      g.__chiDb = undefined; // try again on the next request
    });
  }
  return g.__chiDb;
}

/** Runs read-change-write steps on one collection one at a time, so two requests can't overwrite each other. */
export function serialFor<R>(name: string, fn: () => Promise<R>): Promise<R> {
  const queues = (g.__chiQueues ??= new Map());
  const run = (queues.get(name) ?? Promise.resolve()).then(fn);
  queues.set(name, run.catch(() => {}));
  return run;
}

/** A single settings-like document (e.g. shared settings, push keys), stored in the "config" collection. */
export function docStore<T extends object>(id: string) {
  const col = async () => (await db()).collection<{ _id: string; value: T }>("config");
  return {
    async get(): Promise<T | null> {
      return (await (await col()).findOne({ _id: id }))?.value ?? null;
    },
    async set(value: T) {
      await (await col()).replaceOne({ _id: id }, { value }, { upsert: true });
    },
  };
}
