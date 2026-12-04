import IDS from "./author-orcids.json";

/**
 * ORCID as proof of being an author. The iDs come from the papers themselves: ACM deposits them with Crossref
 * (scripts/build-orcids.mjs), so signing in to one of them, or writing on its record, shows who someone is.
 * Sign-in needs a free ORCID public API client: ORCID_CLIENT_ID, ORCID_CLIENT_SECRET and ORCID_REDIRECT_URI
 * (https://<app>/api/identity/orcid/callback). Without it, the code on the public record works everywhere.
 */
const table = IDS as Record<string, string[]>;
export const orcidsOf = (person: number) => table[String(person)] ?? [];

const env = (k: string) => process.env[k]?.trim() ?? "";
const site = () => env("ORCID_BASE") || "https://orcid.org";
const pub = () => env("ORCID_PUB") || "https://pub.orcid.org";
export const orcidLogin = () => !!(env("ORCID_CLIENT_ID") && env("ORCID_CLIENT_SECRET") && env("ORCID_REDIRECT_URI"));
export const redirectUri = () => env("ORCID_REDIRECT_URI");

export const authorizeUrl = (state: string) =>
  `${site()}/oauth/authorize?${new URLSearchParams({ client_id: env("ORCID_CLIENT_ID"), response_type: "code", scope: "/authenticate", redirect_uri: redirectUri(), state })}`;

/** The iD someone has just signed in to, or null. */
export async function signedInOrcid(code: string): Promise<string | null> {
  const r = await fetch(`${site()}/oauth/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("ORCID_CLIENT_ID"), client_secret: env("ORCID_CLIENT_SECRET"), grant_type: "authorization_code", code, redirect_uri: redirectUri() }),
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { orcid?: string } | null) : null;
  return j?.orcid ?? null;
}

/** Is this code on the public record (keywords, websites or biography)? Throws when ORCID can't be reached. */
export async function recordHas(orcid: string, code: string): Promise<boolean> {
  const r = await fetch(`${pub()}/v3.0/${orcid}/person`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  const j = (await r.json()) as { keywords?: unknown; biography?: unknown; "researcher-urls"?: unknown };
  return JSON.stringify([j.keywords, j.biography, j["researcher-urls"]]).toUpperCase().includes(code);
}
