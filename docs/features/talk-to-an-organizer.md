# Talk to an Organizer (Help Chats)

| Attribute | Value |
|---|---|
| Routes | `/help` (attendee). *Help chats* tab in `/admin` (organizers) |
| Entry points | A button shown by the [Ask Compass Assistant](ask-compass-assistant.md) when it cannot help, when the agent fails, or when the attendee asks for a human |
| Audience | Attendees needing human assistance. Organizing team |
| Availability | Always available. Requires at least one organizer team member with status *available* or *busy* |
| Principal files | `src/app/help/page.tsx`, `src/components/help-chat.tsx`, `src/lib/help-desk.ts`, `src/app/api/help/route.ts`, `src/app/api/admin/help/route.ts`, `src/components/admin/help-panel.tsx` |

## 1. Definition

Talk to an Organizer escalates a question from the automated assistant to a member of the organizing team. The attendee's question opens a help chat with an organizer selected at random among the available ones. Messages, photos, and voice messages can be exchanged in both directions until the chat is closed.

## 2. Significance

Automated assistants inevitably meet questions they cannot answer: individual circumstances, accessibility accommodations, lost items, or urgent problems. Without a human fallback, the attendee meets a dead end, which undermines trust in the whole system.

The escalation path keeps a human in the loop when it matters. It also distributes the load fairly across the team, and individual organizers can manage their availability.

## 3. How to Use

**Attendees:**

1. When the assistant cannot help, select *Talk to an organizer*. The original question is carried over.
2. Write in the help chat. Photos and voice messages can be attached. Select *Notify me when they reply* to receive a push notification.
3. The conversation also appears in *Connect → Chats* under *Organizing committee*.

**Organizers:**

1. Set your status (*available*, *busy*, or *away*) in the dashboard header.
2. Answer chats assigned to you in the *Help chats* tab. An unread badge, a count in the tab title, and an email signal new requests.
3. Close the chat when the question is resolved.

## 4. Design and Implementation

- **Assignment.** The organizer is chosen at random among team members with status *available*. Members who are *busy* are chosen only if no one is available. Members who are *away* are never chosen. The conference chair is a member of the team like everyone else: the chair has a status, can be assigned chats, and replies to them. In addition, the chair can read every chat and set other members' statuses.
- **Notifications.** The assigned organizer receives a designed notification email. The attendee receives a push notification for each reply.
- **Access.** Only the attendee (identified by device key) and the assigned organizer can send messages. The chair has read access.

## 5. Privacy Considerations

- The attendee is identified to the organizer only by their profile name.
- Media follows the same handling and retention rules as other [chats](chats.md).
