# Live Q&A

| Attribute | Value |
|---|---|
| Routes | `/qa`, `/qa?s=<sessionId>`, `/qa?s=<sessionId>&present=1` (projection view) |
| Audience | Session audiences and session chairs |
| Availability | Enabled by organizers (*Live Q&A* flag) |
| Principal files | `src/app/qa/page.tsx`, `src/app/api/qa/route.ts` |

## 1. Definition

Live Q&A lets audience members submit questions for a session and upvote other people's questions. The session chair can project a large-text view of the questions, ordered by votes. Organizers mark questions as answered, and answered questions move to the end of the list.

### Screenshots

![Live Q&A for one day](../screenshots/live-qa.png)

**Figure 1.** Live Q&A for one day: sessions from the attendee's plan appear first, followed by all sessions grouped by category.

## 2. Significance

Spoken question periods favor confident, fluent speakers who sit near the microphone. Attendees who are shy, hard of hearing, non-native English speakers, or physically unable to reach a microphone are disadvantaged. Written questions with collective upvoting:

- broaden participation
- let the audience surface the questions of most general interest
- give chairs a fair, transparent queue under time pressure

## 3. How to Use

1. Open *Connect → Live Q&A*, or select the Q&A link on any session card.
2. Choose a day, then a session. Sessions are grouped by category.
3. Type a question and submit it. Upvote questions you also want answered.
4. **Session chairs:** open the projection view (`&present=1`) on the room's display. It shows the most upvoted questions in large type.

## 4. Design and Implementation

- Questions and votes are stored per session and update live.
- Each device can vote once per question. Devices are identified by hashed keys.
- Organizers moderate questions in *Organizer dashboard → Boards*, which groups them by day. They can mark questions as answered, hide individual questions, or clear the board.
- Asking a question earns a point on the [Energy Leaderboard](energy-leaderboard.md).

## 5. Accessibility and Privacy Considerations

- The projection view uses large type and high contrast so that it remains legible from the back of the room.
- Questions show the asker's profile name.
- Questions and votes are removed by *Delete all my data*.
