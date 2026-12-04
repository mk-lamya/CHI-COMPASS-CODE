/**
 * Optional device-to-device sync without accounts or servers.
 * The attendee's state is compressed into the part of a link after "#", which browsers never send to a server.
 * It is a one-time copy (snapshot), not live sync.
 */
import { useApp, type Card, type Needs, type Prefs } from "./store";
import { asGender } from "./store";

export type Snapshot = {
  prefs: Partial<Prefs>;
  needs: Partial<Needs>;
  interests: string[];
  discover: string[];
  saved: number[];
  card: Card;
  onboarded: boolean;
  firstTimer: boolean | null;
};

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function takeSnapshot(): Snapshot {
  const s = useApp.getState();
  return { prefs: s.prefs, needs: s.needs, interests: s.interests, discover: s.discover, saved: s.saved, card: s.card, onboarded: s.onboarded, firstTimer: s.firstTimer };
}

/** "z" + deflate-compressed JSON when the browser supports it, otherwise "j" + plain JSON. */
export async function encodeSnapshot(snap: Snapshot) {
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, ...snap }));
  if (typeof CompressionStream !== "undefined") return "z" + b64url(await pipe(json, new CompressionStream("deflate-raw")));
  return "j" + b64url(json);
}

const str = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");
const strList = (x: unknown, n = 40) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string").slice(0, n) : []);

/** Decodes and validates a code (or a full /sync#… link). Returns null if it is not a valid CHI Compass code. */
export async function decodeSnapshot(input: string): Promise<Snapshot | null> {
  try {
    const code = (input.includes("#") ? input.slice(input.indexOf("#") + 1) : input).trim();
    let bytes = fromB64url(code.slice(1));
    if (code[0] === "z") bytes = await pipe(bytes, new DecompressionStream("deflate-raw"));
    else if (code[0] !== "j") return null;
    const o = JSON.parse(new TextDecoder().decode(bytes));
    if (o?.v !== 1) return null;
    const c = o.card ?? {};
    return {
      prefs: typeof o.prefs === "object" && o.prefs ? o.prefs : {},
      needs: typeof o.needs === "object" && o.needs ? o.needs : {},
      interests: strList(o.interests),
      discover: strList(o.discover, 3),
      saved: Array.isArray(o.saved) ? o.saved.filter((n: unknown) => Number.isInteger(n)).slice(0, 500) : [],
      card: { name: str(c.name, 60), ...(Number.isInteger(c.person) ? { person: c.person as number } : {}), ...(c.outside === true ? { outside: true } : {}), gender: asGender(c.gender), line: str(c.line, 120), topics: strList(c.topics, 5), connect: strList(c.connect, 8) },
      onboarded: o.onboarded === true,
      firstTimer: typeof o.firstTimer === "boolean" ? o.firstTimer : null,
    };
  } catch {
    return null;
  }
}

export function applySnapshot(s: Snapshot) {
  const app = useApp.getState();
  app.setPrefs(s.prefs);
  app.setNeeds(s.needs);
  app.setSaved(s.saved);
  app.setCard(s.card);
  app.set({ interests: s.interests, discover: s.discover.filter((x) => !s.interests.includes(x)), onboarded: s.onboarded, firstTimer: s.firstTimer, assistantSeen: true });
}
