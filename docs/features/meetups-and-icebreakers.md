# Meetups and Icebreakers

| Attribute | Value |
|---|---|
| Route | `/meetups` |
| Audience | Attendees seeking informal group interaction |
| Availability | Enabled by organizers (*Meetups & icebreakers* flag) |
| Principal files | `src/app/meetups/page.tsx`, `src/app/api/meetups/route.ts`, `src/lib/icebreaker.ts` |

## 1. Definition

This feature has two parts:

- **Meetups.** Small, informal gatherings at the venue that any attendee can create. Each specifies a title, topic, day, time, place, note, and maximum group size. Other attendees join until the group is full.
- **Icebreaker board.** A single question chosen by organizers (for example, a prompt about one's research or the conference). Attendees answer it publicly, and others respond to answers with a "wave".

### Screenshots

![The Meetups and Icebreakers page.](../screenshots/meetups.png)

**Figure 1.** The Meetups and Icebreakers page.

## 2. Significance

Small groups with a stated topic are less intimidating than open receptions, particularly for introverted, neurodivergent, or first-time attendees. A self-organized format also lets the community create gatherings around niche interests that the official program does not cover.

The icebreaker board offers a low-commitment form of interaction. A wave is a lightweight signal of interest that can lead to conversation without the pressure of direct contact.

## 3. How to Use

1. Open *Connect → Meetups & icebreakers*.
2. **To join a meetup:** browse upcoming meetups and select *Join*. A group [chat](chats.md) becomes available to members.
3. **To host a meetup:** select *Start a meetup*, complete the details, and publish. The host can cancel it.
4. **Icebreaker:** read the current question, post an answer, and wave at answers that interest you.

## 4. Design and Implementation

- **Moderation.** Organizers choose the icebreaker question, either from suggestions or in their own words, and moderate meetups and answers in *Organizer dashboard → Boards*.
- **Notifications.** Hosts and members receive notifications when people join or leave and when a meetup is canceled. Authors of icebreaker answers are notified of waves.
- **Points.** Joining or hosting a meetup and answering the icebreaker earn points on the [Energy Leaderboard](energy-leaderboard.md).

## 5. Privacy Considerations

- Participants are shown by their profile name only. No contact details are stored with meetups.
- All entries are deleted by *Delete all my data*.
