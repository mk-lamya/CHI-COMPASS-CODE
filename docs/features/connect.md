# Connect Hub

| Attribute | Value |
|---|---|
| Route | `/connect` |
| Audience | Attendees who wish to interact socially |
| Availability | The hub is always visible. Each social feature is enabled individually by organizers |
| Principal files | `src/app/connect/page.tsx`, `src/components/connect/common.tsx`, `src/lib/shared-settings.ts`, `src/lib/social-server.ts` |

## 1. Definition

Connect is the entry point to the application's social features. It presents each feature the organizers have enabled as a card in a grid:

- [Live Q&A](live-qa.md)
- [Meetups and Icebreakers](meetups-and-icebreakers.md)
- [Meeting Requests](meeting-requests.md)
- [Chats](chats.md)
- [Energy Leaderboard](energy-leaderboard.md)

The profile appears first. The social features remain locked until the attendee's profile contains a name, at least one interest, and at least one preferred way to connect.

### Screenshots

![The Connect hub with every social feature enabled.](../screenshots/connect.png)

**Figure 1.** The Connect hub with every social feature enabled.

## 2. Significance

Social features carry more risk than planning features: unwanted contact, impersonation, and moderation load. Two design choices manage this risk:

1. **Organizer control.** Every social feature is off by default and can be enabled independently, so each conference can choose the level of social interaction it is prepared to moderate.
2. **Profile prerequisite.** Requiring a minimal profile means every participant has stated who they are and how they prefer to be approached before contacting others. Interaction preferences thereby become a shared norm.

## 3. How to Use

1. Open *Connect* from the navigation bar.
2. If the cards are locked, follow the note to complete your profile (see [Profile and Identity](profile-and-identity.md)).
3. Select a feature card to open it. Each feature page has a link back to Connect.

## 4. Design and Implementation

- **Feature flags.** The flags (`FEATURES` in `src/lib/shared-settings.ts`) are stored in the server's shared settings and synchronized to all clients. Server routes check the same flags, so a disabled feature returns *Not Found* even if called directly.
- **Device identity.** Social APIs identify devices only by the SHA-256 hash of a random key generated on the device. Display names are those the attendees chose, subject to [author verification](profile-and-identity.md) for program names.

## 5. Privacy Considerations

- Data created through Connect features is stored on the server, because others must see it. This is stated in *Settings → My data*.
- *Delete all my data* erases all of it.
