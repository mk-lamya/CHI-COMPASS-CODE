import { randomUUID } from "node:crypto";
import { jsonStore } from "./json-store";

/**
 * Organiser accounts, stored server-side in the MongoDB collection "organisers" (never sent to the browser).
 */
export type Organiser = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
  verified?: boolean; // email confirmed
  verifyHash?: string; // sha256 of the email confirmation code (OTP)
  verifyExp?: number;
  verifyTries?: number;
  verifySentAt?: number;
  codeHash?: string; // sha256 of the current verification code
  codeExp?: number;
  codeTries?: number;
  codeSentAt?: number;
  resetHash?: string; // sha256 of the password-reset code
  resetExp?: number;
  resetTries?: number;
  resetSentAt?: number;
  passwordChangedAt?: number;
  status?: "available" | "busy" | "away"; // help-desk availability, set by the organiser
};

const store = jsonStore<Organiser>("organisers.json");

export const normEmail = (e: string) => e.trim().toLowerCase();

const readAll = () => store.read();
const writeAll = (list: Organiser[]) => store.replaceAll(list);

// Writes run one at a time so two requests can't overwrite each other
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>) {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
}

export async function findByEmail(email: string) {
  const e = normEmail(email);
  return (await readAll()).find((o) => o.email === e) ?? null;
}

export async function findAllOrganisers() {
  return readAll();
}

export async function findById(id: string) {
  return (await readAll()).find((o) => o.id === id) ?? null;
}

export class EmailTakenError extends Error {}

export function createOrganiser(input: Pick<Organiser, "name" | "email" | "passwordHash" | "verifyHash" | "verifyExp" | "verifySentAt">) {
  return serial(async () => {
    const list = await readAll();
    const email = normEmail(input.email);
    if (list.some((o) => o.email === email)) throw new EmailTakenError();
    const o: Organiser = { ...input, id: randomUUID(), email, name: input.name.trim(), createdAt: new Date().toISOString(), verified: false };
    list.push(o);
    await writeAll(list);
    return o;
  });
}

/** Applies a change to one account; `patch` may return undefined to leave a field out (deleted). */
export function updateOrganiser(id: string, patch: (o: Organiser) => Partial<Organiser>) {
  return serial(async () => {
    const list = await readAll();
    const i = list.findIndex((o) => o.id === id);
    if (i < 0) return null;
    const next = { ...list[i], ...patch(list[i]) };
    for (const k of Object.keys(next) as (keyof Organiser)[]) if (next[k] === undefined) delete next[k];
    list[i] = next;
    await writeAll(list);
    return next;
  });
}
