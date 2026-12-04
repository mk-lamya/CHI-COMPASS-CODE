import DOMAINS from "./affiliation-domains.json";
import { normName } from "./people-search";

/**
 * When is an email address good proof that someone is a certain author? Only when it is at that author's own institution
 * (from the CHI program) AND its first part is built from their name. Anything else is refused; ORCID is the main way (lib/orcid.ts).
 */
const table = DOMAINS as Record<string, string[]>;
export const domainsFor = (institutions: string[]) => [...new Set(institutions.flatMap((i) => table[i] ?? []))];
export const atDomain = (email: string, domains: string[]) => {
  const d = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  return domains.some((x) => d === x || d.endsWith("." + x));
};

/** jane.smith, smith_jane, jsmith, smithj, jmsmith, jane.smith2 … but not smith, jane or js, which others could have too. */
export function addressHasName(email: string, name: string) {
  const local = normName(email.slice(0, email.lastIndexOf("@")).split("+")[0]).replace(/[^a-z]/g, "");
  const t = normName(name).split(/[^a-z]+/).filter(Boolean);
  if (t.length < 2 || local.length < 4) return false;
  const ok = new Set<string>();
  const add = (first: string[], last: string[]) => {
    const l = last.join(""), f = first.join(""), ini = first.map((x) => x[0]).join("");
    if (l.length < 2) return;
    for (const g of [f, first[0], first[0] + first.slice(1).map((x) => x[0]).join("")]) if (g.length >= 2) ok.add(g + l).add(l + g);
    // Initials only with a longer last name: "jli" fits too many people
    if (l.length >= 4) ok.add(first[0][0] + l).add(l + first[0][0]).add(ini + l).add(l + ini);
  };
  for (let i = 1; i < t.length; i++) {
    add(t.slice(0, i), t.slice(i)); // "van der Berg", double names
    add(t.slice(0, i), [t[t.length - 1]]);
  }
  return ok.has(local);
}
export type Proof = "orcid" | "list" | "work" | "organizer";
