import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/admin-auth";
import { clean } from "@/lib/json-store";
import { fingerprint, grant, orcidProofs } from "@/lib/identity";
import { orcidsOf, redirectUri, signedInOrcid } from "@/lib/orcid";
import { personName } from "@/lib/people-server";
import { ORCID_COOKIE } from "../cookie";

/** Back from orcid.org: the iD signed in to must be one that is on the chosen author's papers. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const state = clean(q.get("state"), 80), code = clean(q.get("code"), 80);
  const mine = request.cookies.get(ORCID_COOKIE)?.value ?? "";
  // Taken out first, so a state works only once
  const row = state
    ? await orcidProofs.update((list) => {
        const i = list.findIndex((x) => x.kind === "login" && x.secret === state);
        return i < 0 ? null : list.splice(i, 1)[0];
      })
    : null;
  const done = (result: string) => {
    const [path, hash] = (row?.back ?? "/card").split("#");
    const res = NextResponse.redirect(new URL(`${path}?orcid=${result}${hash ? "#" + hash : ""}`, redirectUri() || request.nextUrl.origin));
    res.cookies.set(ORCID_COOKIE, "", { path: "/api/identity/orcid", maxAge: 0 });
    return res;
  };
  if (!row || row.exp < Date.now() || !mine || !safeEqual(mine, state)) return done("expired");
  if (!code) return done("canceled");
  const orcid = await signedInOrcid(code);
  if (!orcid) return done("failed");
  const name = await personName(row.person);
  if (!name || !orcidsOf(row.person).includes(orcid)) return done("other");
  await grant({ keyHash: row.keyHash, person: row.person, name, emailHash: await fingerprint("email", "orcid:" + orcid), domain: "orcid.org" }, "orcid");
  return done("ok");
}
