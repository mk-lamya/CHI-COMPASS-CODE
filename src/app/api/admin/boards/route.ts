import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, STEP_UP_COOKIE, readSession, readStepUp } from "@/lib/admin-auth";
import { createHash } from "node:crypto";
import { chatMessages, icebreakers, meetProfiles, meetRequests, meetups, players, questions, scoreOf, unaward, type Player } from "@/lib/social-server";
import { db } from "@/lib/db";
import { clean } from "@/lib/json-store";
import { fingerprint, identities, listedEmails } from "@/lib/identity";
import { normName } from "@/lib/people-search";
import { isChiName } from "@/lib/people-server";
import { dropGroupMedia, dropMedia } from "@/lib/chat-media";
import { programme } from "@/lib/agent/tools";
import { currentPrompt, promptTexts, setPrompt } from "@/lib/icebreaker";

/**
 * Organisers only: moderate the Connect boards (Q&A, meetups, icebreakers, meeting profiles). Device keys and contact details are never shown here.
 * GET → overview.  PATCH { kind: "prompt", text } → the icebreaker question attendees see ("" = none).  PATCH { kind, id, action } → a change (needs the emailed code); { kind, action: "clear" } removes
 * everything on that board. Removed leaderboard players are copied to "players_backup".
 */
/** A short id for a player that never reveals their (hashed) device key. */
const pid = (keyHash: string) => createHash("sha256").update("player:" + keyHash).digest("hex").slice(0, 12);
const shown = (pl: Player) => pl.name || `Attendee ${pl.keyHash.slice(0, 4).toUpperCase()}`;
/** Keeps a copy of removed players, so an organiser's mistake can be undone by hand. */
async function backup(list: Player[], by: string) {
  if (list.length) await (await db()).collection("players_backup").insertMany(list.map((x) => ({ ...x, removedAt: new Date(), removedBy: by })));
}
export async function GET(request: NextRequest) {
  if (!readSession(request.cookies.get(ADMIN_COOKIE)?.value)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const p = await programme();
  const [qs, ms, ibs, profiles, reqs, pls, chats] = await Promise.all([questions.read(), meetups.read(), icebreakers.read(), meetProfiles.read(), meetRequests.read(), players.read(), chatMessages.read()]);
  const meetupTitle = new Map(ms.map((m) => [m.id, m.title]));
  const prompt = await promptTexts();
  return NextResponse.json(
    {
      prompt: (await currentPrompt())?.text ?? "",
      questions: qs
        .sort((a, b) => b.at - a.at)
        .slice(0, 300)
        .map((q) => ({ id: q.id, session: p.sessionById.get(q.sessionId)?.n ?? "", day: p.sessionById.has(q.sessionId) ? p.dayOf(p.sessionById.get(q.sessionId)!.st) : "", sessionId: q.sessionId, text: q.text, name: q.name, votes: q.votes.length, answered: q.answered, hidden: !!q.hidden, at: q.at })),
      meetups: ms.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)).map((m) => ({ id: m.id, title: m.title, day: m.day, time: m.time, place: m.place, note: m.note, people: m.members.map((x) => x.name) })),
      icebreakers: ibs.sort((a, b) => b.at - a.at).slice(0, 300).map((x) => ({ id: x.id, prompt: prompt.get(x.promptId) ?? "", text: x.text, name: x.name, waves: x.waves.length, at: x.at })),
      profiles: profiles.map((x) => ({ id: x.id, name: x.name, line: x.line, open: x.open })),
      // Group chats only: private chats (dm:) are never shown to organisers
      chats: chats
        .filter((m) => !m.threadId.startsWith("dm:"))
        .slice(-300)
        .reverse()
        .map((m) => ({ id: m.id, where: m.threadId.startsWith("s:") ? `Session: ${p.sessionById.get(Number(m.threadId.slice(2)))?.n ?? ""}` : m.threadId.startsWith("ou:") ? "Outing group chat" : `Meetup: ${meetupTitle.get(m.threadId.slice(3)) ?? ""}`, name: m.name, text: m.text, media: m.media, hidden: !!m.hidden, at: m.at })),
      names: (await identities.read()).sort((a, b) => b.at - a.at).map((x) => ({ id: x.id, name: x.name, domain: x.domain, how: x.how ?? "old", at: x.at })),
      listed: (await listedEmails.read()).length,
      leaderboard: await (async () => {
        return pls
          .map((x) => ({ x, s: scoreOf(x, p.days) }))
          .filter((r) => r.s.total > 0 || r.x.activity.length > 0)
          .sort((a, b) => b.s.total - a.s.total)
          .map(({ x, s }) => ({ id: pid(x.keyHash), name: shown(x), points: s.total, sessions: s.byType.checkin ?? 0 }));
      })(),
      stats: {
        players: pls.filter((x) => x.activity.length).length,
        requests: reqs.length,
        accepted: reqs.filter((r) => r.status === "accepted").length,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: NextRequest) {
  const s = readSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!readStepUp(request.cookies.get(STEP_UP_COOKIE)?.value, s.sub)) return NextResponse.json({ error: "Confirm this change with the code sent to your email.", stepUp: true }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as { kind?: string; id?: string; action?: string; text?: string };
  const id = String(b.id ?? "");
  if (b.kind === "prompt") {
    const text = clean(b.text, 160);
    if (text && text.length < 8) return NextResponse.json({ error: "Write a question (at least a few words)." }, { status: 400 });
    await setPrompt(text || null);
    return NextResponse.json({ ok: true });
  }
  // The registration list: "Full name, email" per line. Only fingerprints are kept.
  if (b.kind === "list") {
    const rows: { name: string; emailHash: string }[] = [];
    let skipped = 0;
    for (const line of String(b.text ?? "").slice(0, 2_000_000).split(/\r?\n/)) {
      const email = line.match(/[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}/i)?.[0]?.toLowerCase();
      if (!email) continue;
      const cells = line.replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ").split(/[,;\t<>"]+/).map((x) => x.trim()).filter(Boolean);
      // "Jane Smith, jane@…", "Jane, Smith, jane@…" or "Smith, Jane, jane@…"
      let name = "";
      for (const c of [cells[0], cells.slice(0, 2).join(" "), cells.slice(0, 2).reverse().join(" ")]) if (!name && c && (await isChiName(c))) name = c;
      if (name) rows.push({ name: normName(name), emailHash: await fingerprint("email", email) });
      else skipped++;
    }
    if (!rows.length) return NextResponse.json({ error: "No line has the name of a CHI author and an email address." }, { status: 400 });
    await listedEmails.update((list) => {
      const have = new Set(list.map((x) => x.name + x.emailHash));
      for (const r of rows) {
        if (have.has(r.name + r.emailHash)) continue;
        have.add(r.name + r.emailHash);
        list.push(r);
      }
    });
    // Anyone using one of these names with another address loses it (an ORCID sign-in stays: it is proof by itself)
    const all = await listedEmails.read();
    const wrong = (x: { name: string; emailHash: string; how?: string }) => x.how !== "orcid" && all.some((l) => l.name === normName(x.name)) && !all.some((l) => l.name === normName(x.name) && l.emailHash === x.emailHash);
    await identities.update((list) => void list.splice(0, list.length, ...list.filter((x) => !wrong(x))));
    return NextResponse.json({ ok: true, added: rows.length, skipped });
  }
  if (b.action === "clear") {
    const wipe = <T>(list: T[]) => list.splice(0, list.length);
    let removed = 0;
    if (b.kind === "question") {
      const gone = await questions.update(wipe);
      for (const q of gone) await unaward(q.keyHash, "question", q.id);
      removed = gone.length;
    } else if (b.kind === "meetup") removed = (await meetups.update(wipe)).length;
    else if (b.kind === "icebreaker") removed = (await icebreakers.update(wipe)).length;
    else if (b.kind === "identity") removed = (await identities.update(wipe)).length;
    else if (b.kind === "emails") removed = (await listedEmails.update(wipe)).length;
    else if (b.kind === "profile") removed = (await meetProfiles.update(wipe)).length;
    else if (b.kind === "leaderboard") {
      const gone = await players.update(wipe);
      await backup(gone, s.sub);
      removed = gone.length;
    } else if (b.kind === "chat") {
      // group chats only: private chats are never touched by organisers
      removed = await chatMessages.update((list) => {
        const keep = list.filter((m) => m.threadId.startsWith("dm:"));
        const n = list.length - keep.length;
        list.splice(0, list.length, ...keep);
        return n;
      });
      await dropGroupMedia();
    }
    else return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    return NextResponse.json({ ok: true, removed });
  }
  if (b.kind === "question") {
    let owner: string | null = null;
    await questions.update((list) => {
      const q = list.find((x) => x.id === id);
      if (!q) return;
      if (b.action === "answered") q.answered = !q.answered;
      if (b.action === "hide") q.hidden = !q.hidden;
      if (b.action === "remove") {
        owner = q.keyHash;
        list.splice(list.indexOf(q), 1);
      }
    });
    if (owner) await unaward(owner, "question", id);
  } else if (b.kind === "meetup") await meetups.update((list) => void (list.findIndex((x) => x.id === id) >= 0 && list.splice(list.findIndex((x) => x.id === id), 1)));
  else if (b.kind === "icebreaker") await icebreakers.update((list) => void (list.findIndex((x) => x.id === id) >= 0 && list.splice(list.findIndex((x) => x.id === id), 1)));
  else if (b.kind === "chat") {
    const gone = await chatMessages.update((list) => {
      const i = list.findIndex((x) => x.id === id && !x.threadId.startsWith("dm:"));
      if (i < 0) return [];
      if (b.action !== "hide") return list.splice(i, 1);
      list[i].hidden = !list[i].hidden;
      return [];
    });
    await dropMedia(gone.map((m) => m.media?.id));
  }
  else if (b.kind === "profile") await meetProfiles.update((list) => void (list.findIndex((x) => x.id === id) >= 0 && list.splice(list.findIndex((x) => x.id === id), 1)));
  else if (b.kind === "identity") await identities.update((list) => void (list.findIndex((x) => x.id === id) >= 0 && list.splice(list.findIndex((x) => x.id === id), 1)));
  else if (b.kind === "player") {
    const gone = await players.update((list) => {
      const i = list.findIndex((x) => pid(x.keyHash) === id);
      return i < 0 ? [] : list.splice(i, 1);
    });
    if (!gone.length) return NextResponse.json({ error: "That player is no longer on the leaderboard." }, { status: 404 });
    await backup(gone, s.sub);
  } else return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
