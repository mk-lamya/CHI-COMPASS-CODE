import { randomUUID } from "node:crypto";
import { Binary } from "mongodb";
import { db } from "./db";

/**
 * Photos and voice messages of the chats, one document each ("chat-media"). They follow their message: deleted with it,
 * at the latest a week after CHI. A file that was uploaded but never sent is removed after an hour.
 */
export type MediaKind = "image" | "audio";
type Doc = { _id: string; threadId: string; keyHash: string; kind: MediaKind; mime: string; used: boolean; at: number; data: Binary };
const col = async () => (await db()).collection<Doc>("chat-media");
export const MEDIA_MAX: Record<MediaKind, number> = { image: 2_000_000, audio: 3_000_000 };

/** What a file really is, from its first bytes (the type the browser claims is not trusted). */
export function sniff(b: Uint8Array): { kind: MediaKind; mime: string } | null {
  const at = (i: number, t: string) => [...t].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: "image", mime: "image/jpeg" };
  if (b[0] === 0x89 && at(1, "PNG")) return { kind: "image", mime: "image/png" };
  if (at(0, "RIFF") && at(8, "WEBP")) return { kind: "image", mime: "image/webp" };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: "audio", mime: "audio/webm" };
  if (at(0, "OggS")) return { kind: "audio", mime: "audio/ogg" };
  if (at(4, "ftyp")) return { kind: "audio", mime: "audio/mp4" };
  return null;
}

export async function saveMedia(threadId: string, keyHash: string, bytes: Buffer, type: { kind: MediaKind; mime: string }) {
  const id = randomUUID();
  await (await col()).insertOne({ _id: id, threadId, keyHash, ...type, used: false, at: Date.now(), data: new Binary(bytes) });
  return id;
}
/** Attaches an uploaded file to a message: only its sender's, in that chat, and only once. */
export const takeMedia = async (id: string, threadId: string, keyHash: string) => (await (await col()).findOneAndUpdate({ _id: id, threadId, keyHash, used: false }, { $set: { used: true } }, { projection: { kind: 1 } }))?.kind ?? null;
export const getMedia = async (id: string) => (await col()).findOne({ _id: id, used: true });
export const dropMedia = async (ids: (string | undefined)[]) => {
  const list = ids.filter((x): x is string => !!x);
  if (list.length) await (await col()).deleteMany({ _id: { $in: list } });
};
/** "Delete all my data", and an organizer clearing the group chats. */
export const dropMediaOf = async (keyHashes: string[], threads: string[]) => void (await (await col()).deleteMany({ $or: [{ keyHash: { $in: keyHashes } }, { threadId: { $in: threads } }] }));
export const dropGroupMedia = async () => void (await (await col()).deleteMany({ threadId: { $not: /^dm:/ } }));
export async function purgeMedia(cut: number) {
  await (await col()).deleteMany({ $or: [{ used: false, at: { $lt: Date.now() - 3600_000 } }, ...(cut ? [{ at: { $lt: cut } }] : [])] });
}
