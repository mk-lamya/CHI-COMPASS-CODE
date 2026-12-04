# Device Sync

| Attribute | Value |
|---|---|
| Route | `/sync` |
| Audience | Attendees who use more than one device |
| Availability | Always enabled |
| Principal files | `src/app/sync/page.tsx`, `src/lib/sync.ts` |

## 1. Definition

Device Sync transfers an attendee's preferences, interests, saved sessions, and profile from one device to another without an account and without a server. The data is packed into a compressed snapshot inside a link. The link can be shown as a QR code, copied, or pasted.

### Screenshots

![The Device Sync page, which offers a QR code and a link to send this device's data, and a camera or paste option to receive it.](../screenshots/sync.png)

**Figure 1.** The Device Sync page, which offers a QR code and a link to send this device's data, and a camera or paste option to receive it.

## 2. Significance

Account-free design protects privacy and satisfies the competition's requirement that the application work without login. Its usual cost is that data is tied to one device. Device Sync removes that cost while keeping the privacy guarantee: the snapshot travels directly between the attendee's own devices.

## 3. How to Use

1. On the device that holds your data, open *Settings → My data → Sync to another device*.
2. In *Send from this device*, display the QR code, or copy the link.
3. On the other device, open `/sync`. Then scan the QR code with the camera or paste the link.
4. Review the confirmation, which lists what will be replaced, and select *Import*.

## 4. Design and Implementation

1. The snapshot (preferences, needs, interests, saved sessions, profile, onboarding state) is serialized to JSON.
2. It is compressed with the browser's `CompressionStream` (`deflate-raw`), with an uncompressed fallback.
3. It is base64url-encoded and placed in the URL fragment (`/sync#…`). Browsers never transmit the fragment to the server.
4. On import, the snapshot is decoded, validated, and sanitized before it is written to the store. The fragment is then cleared from the address bar.

## 5. Privacy and Limitations

- The snapshot is a one-time copy, not continuous synchronization. Later changes must be synced again.
- The link contains the attendee's data. It should be shared only between the attendee's own devices.
- Shared access needs are deliberately not synchronized, to avoid counting one attendee twice in organizer totals.
