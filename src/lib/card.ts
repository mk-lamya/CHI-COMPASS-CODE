import type { Card } from "./store";
import { asGender } from "./store";

export const CONNECT_OPTIONS = [
  { id: "approach", label: "Happy to be approached" },
  { id: "text", label: "I prefer written / text chat" },
  { id: "quiet", label: "Let's talk somewhere quiet" },
  { id: "walk", label: "Walk-and-talk welcome" },
  { id: "eye", label: "I may not make eye contact, but I'm still listening" },
  { id: "handshake", label: "Please ask before handshakes or hugs" },
  { id: "slow", label: "Please speak slowly: English is not my first language" },
  { id: "coffee", label: "Coffee chats welcome" },
] as const;

/** Card data lives in the URL hash only, it is never sent to any server. */
export function encodeCard(c: Card) {
  const json = JSON.stringify({ v: 1, n: c.name.slice(0, 60), ...(c.person ? { p: c.person } : {}), g: c.gender, l: c.line.slice(0, 120), t: c.topics.slice(0, 5), c: c.connect });
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCard(s: string): Card | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const o = JSON.parse(new TextDecoder().decode(bytes));
    if (o?.v !== 1) return null;
    const str = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");
    const list = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string").slice(0, 8) : []);
    return { name: str(o.n, 60), ...(Number.isInteger(o.p) ? { person: o.p as number } : {}), gender: asGender(o.g), line: str(o.l, 120), topics: list(o.t), connect: list(o.c) };
  } catch {
    return null;
  }
}

/** Accepts a full URL or a bare code and returns the encoded card part. */
export function extractCode(input: string) {
  const i = input.indexOf("#");
  return (i >= 0 ? input.slice(i + 1) : input).trim();
}
