import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { jsonStore } from "./json-store";
import { docStore } from "./db";
import { looksLikeChiName, isChiName } from "./people-server";
import type { Proof } from "./identity-rules";

/**
 * Who may use an author's name. Nobody has to approve anything: it takes one of these proofs (Proof), checked by the app.
 *  - "orcid": they sign in to the ORCID iD that ACM published with their paper, or put a code on its public record
 *    (lib/orcid.ts; 98% of the people in the program have one);
 *  - "work": a code to an address at the author's own institution and built from their name (identity-rules.ts);
 *  - "list": a code to the address in the registration list organizers can import under Boards. For the names in it, no
 *    other address is accepted.
 * A confirmed address or iD is not kept, only a keyed fingerprint and the domain, which is shown on their profile.
 * Attendees who aren't in the program type their own name and are labeled "Attendee".
 */
/** how: missing on names confirmed before these rules; they no longer count. */
export type Identity = { id: string; keyHash: string; person: number; name: string; emailHash: string; domain: string; how?: Proof; at: number };
export const identities = jsonStore<Identity>("identities.json");
/** The organizers' registration list: fingerprints only. */
export type ListedEmail = { name: string; emailHash: string };
export const listedEmails = jsonStore<ListedEmail>("identity-list.json");
/** An ORCID sign-in or record check under way: a secret, for one device and one person. */
export type OrcidProof = { kind: "login" | "record"; secret: string; keyHash: string; person: number; back: string; exp: number };
export const orcidProofs = jsonStore<OrcidProof>("orcid-proofs.json");
export type IdentityCode = { how: Proof; keyHash: string; person: number; emailHash: string; domain: string; codeHash: string; exp: number; tries: number; sentAt: number };
export const identityCodes = jsonStore<IdentityCode>("identity-codes.json");

/** A random key of our own, so the fingerprints can't be reversed by trying addresses without the database. */
const secretStore = docStore<{ key: string }>("identity-key");
let secretP: Promise<string> | null = null;
const secret = () => {
  secretP ??= (async () => {
    const saved = await secretStore.get();
    if (saved) return saved.key;
    const key = randomBytes(32).toString("hex");
    await secretStore.set({ key });
    return key;
  })();
  secretP.catch(() => (secretP = null));
  return secretP;
};
export const fingerprint = async (kind: "email" | "code", value: string) => createHmac("sha256", await secret()).update(`${kind}:${value}`).digest("hex");

export const NAME_ERROR = "Finish your name in your Profile first: choose it from the CHI program and confirm it’s you, or check “I’m not in the program”.";
export const identityOf = async (keyHash: string | null) => (keyHash ? ((await identities.read()).find((x) => x.keyHash === keyHash && x.how) ?? null) : null);
/** Has someone proved this name with another email address? (An ORCID sign-in of the same author is no conflict.) */
export const takenBy = (list: Identity[], person: number, emailHash: string) => list.some((x) => x.person === person && x.emailHash !== emailHash && (x.how === "work" || x.how === "list" || x.how === "organizer"));
/** Gives a name to a device: one name per device, and one person per address. False if someone else already proved it's theirs. */
export const grant = (row: Pick<Identity, "keyHash" | "person" | "name" | "emailHash" | "domain">, how: Proof) =>
  identities.update((list) => {
    // A second work address for the same name is refused; ORCID and the registration list always decide
    if (how === "work" && takenBy(list, row.person, row.emailHash)) return false;
    // Names confirmed before these rules give way
    const keep = list.filter((x) => x.keyHash !== row.keyHash && !(x.emailHash === row.emailHash && x.person !== row.person) && !(x.person === row.person && !x.how));
    list.splice(0, list.length, ...keep, { id: randomUUID(), keyHash: row.keyHash, person: row.person, name: row.name, emailHash: row.emailHash, domain: row.domain, how, at: Date.now() });
    return true;
  });

/** May this device use this name? A program name needs its confirmed email; other names must not look like a program name. */
export async function mayUseName(keyHash: string | null, name: string) {
  if (await isChiName(name)) return (await identityOf(keyHash))?.name === name;
  return name.length >= 3 && !(await looksLikeChiName(name));
}
