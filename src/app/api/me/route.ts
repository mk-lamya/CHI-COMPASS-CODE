import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { clean, clientIp, jsonStore, rateLimited } from "@/lib/json-store";
import { chatBlocks, chatMessages, chatProfiles, deviceHash, icebreakers, meetProfiles, meetRequests, meetups, outingHash, players, questions } from "@/lib/social-server";
import { outingStore, reportStore } from "@/lib/server-stores";
import { db } from "@/lib/db";
import { accessKey, accessStore } from "@/lib/access-server";
import { identities, identityCodes, orcidProofs } from "@/lib/identity";
import { pushSubs } from "@/lib/push";
import { dropMediaOf } from "@/lib/chat-media";

/**
 * "Delete all my data": removes everything the server holds for this device, found by the keys the device sends
 * (x-device-key for Connect, x-outing-key for outings, x-community-key for the community directory).
 * Removed: points, Q&A questions and votes, meetups joined (and empty ones), icebreakers and waves, meeting profile,
 * meeting requests and their private chats, chat messages and blocks, push subscriptions, outings, community profile.
 * Day feedback is anonymous; room reports are kept for the organisers but unlinked from this device.
 */
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function DELETE(request: NextRequest) {
  if (rateLimited(`me:${clientIp(request.headers)}`, 10, 10 * 60 * 1000)) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  const me = deviceHash(request);
  const out = outingHash(request);
  const ck = clean(request.headers.get("x-community-key"), 100);
  const community = ck.length >= 20 ? sha256(`community:${ck}`) : null;
  const removed: Record<string, number> = {};
  const drop = <T>(name: string, list: T[], keep: (x: T) => boolean) => {
    const before = list.length;
    const kept = list.filter(keep);
    list.splice(0, list.length, ...kept);
    if (before - kept.length) removed[name] = before - kept.length;
  };

  const access = accessKey(request);
  if (access) await accessStore.update((l) => drop("access needs", l, (x) => x.who !== access));
  if (me) {
    await players.update((l) => drop("points", l, (x) => x.keyHash !== me));
    await questions.update((l) => {
      drop("questions", l, (x) => x.keyHash !== me);
      for (const q of l) q.votes = q.votes.filter((v) => v !== me);
    });
    await meetups.update((l) => {
      for (const m of l) m.members = m.members.filter((x) => x.keyHash !== me);
      drop("empty meetups", l, (m) => m.members.length > 0);
    });
    await icebreakers.update((l) => {
      drop("icebreakers", l, (x) => x.keyHash !== me);
      for (const i of l) i.waves = i.waves.filter((w) => w !== me);
    });
    await meetProfiles.update((l) => drop("meeting profile", l, (x) => x.keyHash !== me));
    const dmThreads = new Set<string>();
    await meetRequests.update((l) => {
      for (const r of l) if (r.fromHash === me || r.toHash === me) dmThreads.add(`dm:${r.id}`);
      drop("meeting requests", l, (r) => r.fromHash !== me && r.toHash !== me);
    });
    await chatMessages.update((l) => drop("chat messages", l, (m) => m.keyHash !== me && !dmThreads.has(m.threadId)));
    await dropMediaOf([me], [...dmThreads]);
    await identities.update((l) => drop("confirmed name", l, (x) => x.keyHash !== me));
    await orcidProofs.update((l) => drop("ORCID checks", l, (x) => x.keyHash !== me));
    await identityCodes.update((l) => drop("email codes", l, (x) => x.keyHash !== me));
    await chatProfiles.update((l) => drop("chat profile", l, (x) => x.keyHash !== me));
    await chatBlocks.update((l) => drop("chat blocks", l, (b) => b.by !== me && !dmThreads.has(b.threadId)));
    // Room reports stay (organisers may still be fixing the room), but no longer point to this device
    await reportStore.update((l) => {
      for (const r of l) if (r.keyHash === me) delete r.keyHash;
    });
    // …and the copies organisers' removals left behind
    await (await db()).collection("players_backup").deleteMany({ keyHash: me });
    await pushSubs.update((l) => drop("notification subscriptions", l, (s) => s.keyHash !== me));
  }
  if (out) {
    await outingStore.update((l) => {
      for (const o of l) o.members = o.members.filter((m) => m.keyHash !== out);
      drop("empty outings", l, (o) => o.members.length > 0);
    });
    await chatMessages.update((l) => drop("outing chat messages", l, (m) => m.keyHash !== out));
  }
  if (community) {
    const store = jsonStore<{ keyHash: string }>("community.json");
    await store.update((l) => drop("community profile", l, (x) => x.keyHash !== community));
  }
  return NextResponse.json({ ok: true, removed });
}
