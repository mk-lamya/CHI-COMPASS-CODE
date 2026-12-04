/**
 * Web Push: organiser announcements reach attendees' phones and laptops even when the app is closed.
 * Keys (VAPID) come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY, or are generated once and kept in the database ("config" → "vapid").
 * A subscription is only an anonymous push address from the browser: no name, no device key.
 */
import webpush, { type PushSubscription } from "web-push";
import { jsonStore } from "./json-store";
import { docStore } from "./db";

/** keyHash links a subscription to a device's (hashed) Connect key, so personal notices reach the right person only. */
/** outingHash: the same device's (hashed) outings key, so outing groups can reach their members too. */
export type StoredSub = { endpoint: string; keys: { p256dh: string; auth: string }; at: number; keyHash?: string; outingHash?: string };
export const pushSubs = jsonStore<StoredSub>("push-subscriptions.json");

const keyStore = docStore<{ publicKey: string; privateKey: string }>("vapid");
let keysP: Promise<{ publicKey: string; privateKey: string }> | null = null;
export function vapidKeys() {
  keysP ??= (async () => {
    const pub = process.env.VAPID_PUBLIC_KEY?.trim(), priv = process.env.VAPID_PRIVATE_KEY?.trim();
    if (pub && priv) return { publicKey: pub, privateKey: priv };
    const saved = await keyStore.get();
    if (saved) return saved;
    const k = webpush.generateVAPIDKeys();
    await keyStore.set(k);
    return k;
  })();
  return keysP;
}

/** expires: time (ms) after which the notification is removed from the device (organiser announcements: 1 minute). */
type Payload = { title: string; body: string; tag: string; url: string; urgent?: boolean; expires?: number };
/** Sends a notification to every subscribed device (organiser announcements). */
export const pushToAll = (payload: Payload) => send(payload, () => true);
/** Sends a notification only to the device(s) of one attendee (e.g. a meeting request for them). */
export const pushToDevice = (keyHash: string, payload: Payload) => send(payload, (s) => s.keyHash === keyHash);

/**
 * Sends to the people involved in something (a chat, an outing, a meetup), by their hashed device keys and/or
 * outing keys, never to the device that caused it. Fire-and-forget: a failed notification never breaks the action.
 */
export function pushToPeople(to: { devices?: (string | null | undefined)[]; outings?: (string | null | undefined)[]; except?: (string | null | undefined)[] }, payload: Payload) {
  const devices = new Set(to.devices?.filter(Boolean) as string[]);
  const outings = new Set(to.outings?.filter(Boolean) as string[]);
  const except = new Set(to.except?.filter(Boolean) as string[]);
  if (!devices.size && !outings.size) return;
  void send(payload, (s) => !(s.keyHash && except.has(s.keyHash)) && !(s.outingHash && except.has(s.outingHash)) && ((!!s.keyHash && devices.has(s.keyHash)) || (!!s.outingHash && outings.has(s.outingHash)))).catch(() => {});
}

/** Sends to the matching subscriptions; drops the ones the browser says are gone. */
async function send(payload: Payload, match: (s: StoredSub) => boolean) {
  const k = await vapidKeys();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:organisers@chi-compass.invalid";
  const subs = (await pushSubs.read()).filter(match);
  const gone = new Set<string>();
  let sent = 0;
  await Promise.all(
    subs.map((s) =>
      webpush
        .sendNotification(s as PushSubscription, JSON.stringify(payload), { vapidDetails: { subject, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: payload.expires ? Math.max(1, Math.round((payload.expires - Date.now()) / 1000)) : 6 * 3600, urgency: payload.urgent ? "high" : "normal" })
        .then(() => void sent++)
        .catch((e: { statusCode?: number }) => {
          if (e.statusCode === 404 || e.statusCode === 410) gone.add(s.endpoint);
        })
    )
  );
  if (gone.size) await pushSubs.update((list) => void list.splice(0, list.length, ...list.filter((s) => !gone.has(s.endpoint))));
  return { sent, devices: subs.length };
}
