# Chats

| Attribute | Value |
|---|---|
| Routes | `/chat`, `/chat/profile` |
| Audience | Attendees connected through other social features |
| Availability | Enabled by organizers (*Chats* flag). Organizer help chats are always shown |
| Principal files | `src/app/chat/page.tsx`, `src/app/api/chat/route.ts`, `src/app/api/chat/media/route.ts`, `src/components/chat-media.tsx`, `src/lib/social-server.ts` |

## 1. Definition

Chats provides text conversations, with optional photos and voice messages, in five categories. Each category has its own color and icon:

| Category | Participants |
|---|---|
| Private | The two parties of an accepted [meeting request](meeting-requests.md) |
| Meetup | Members of a [meetup](meetups-and-icebreakers.md) |
| Outing | Members of a [city outing](city-outings.md) |
| Session | Anyone discussing a given session |
| Organizing committee | An attendee and the organizer assigned to their help request (see [Talk to an Organizer](talk-to-an-organizer.md)) |

### Screenshots

![The Chats page before any conversation has started, explaining how each category of chat is opened.](../screenshots/chats.png)

**Figure 1.** The Chats page before any conversation has started, explaining how each category of chat is opened.

## 2. Significance

Contact through the application is tied to a shared context: an accepted meeting, a group, a session, or a help request. This keeps conversations purposeful and reduces the opportunity for unsolicited messages. Attendees do not need to exchange personal messaging accounts.

Written and voice channels together accommodate different communication preferences. Some attendees prefer text to speech. Others find typing difficult.

## 3. How to Use

1. Open *Connect → Chats*. The list shows conversations by category, with a filter.
2. Open a conversation and write a message. Optionally attach a photo or record a voice message of up to two minutes.
3. Select a participant's avatar to view their profile, see what you share, and send a meeting request if they are open to one.
4. Block a private conversation if necessary. Blocking closes it for both parties.

## 4. Design and Implementation

- **Access control.** Every request is checked against the category's membership rules. Strangers receive *Forbidden*.
- **Photos.** Photos are re-encoded on the device before upload, which removes embedded metadata such as location.
- **Voice message transcripts.** Each voice message is transcribed when it is sent, by Whisper on the application server (see [Ask Compass Assistant](ask-compass-assistant.md)). The transcript appears under the player, so deaf and hard-of-hearing participants, or anyone who cannot play audio, can read it. It is stored with the message and deleted with it. If transcription fails, the voice message is still sent, without text.
- **Notifications.** New messages notify the other participants, grouped per conversation (see [Announcements and Notifications](announcements-and-notifications.md)).
- **Profiles.** Each message stores a snapshot of the writer's public profile, visible only to members of that conversation.

## 5. Privacy and Retention

- Messages and media are deleted seven days after the conference ends, or immediately by *Delete all my data*.
- Organizers can moderate session, meetup, and outing chats in *Organizer dashboard → Boards*. They cannot read private chats.
