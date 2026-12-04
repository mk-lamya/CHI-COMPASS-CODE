# Energy Leaderboard

| Attribute | Value |
|---|---|
| Route | `/leaderboard` (full view). Compact view on [Home](home.md) |
| Audience | All attendees |
| Availability | Enabled by organizers (*Energy leaderboard* flag) |
| Principal files | `src/app/leaderboard/page.tsx`, `src/app/api/leaderboard/route.ts`, `src/lib/social.ts` (`POINTS`), `src/lib/social-server.ts` (`scoreOf`), `src/components/connect/day-by-category.tsx` |

## 1. Definition

The Energy Leaderboard is a gamification layer that rewards attendance, participation, and pacing. Points are fixed:

| Activity | Points |
|---|---|
| Checking in to a session | 5 |
| **Pace bonus:** a day whose sessions stay within the attendee's energy budget | +5 per day |
| Asking a Live Q&A question | 1 |
| Answering the icebreaker | 1 |
| Joining a meetup | 2 |
| Hosting a meetup | 3 |
| An accepted meeting | 2 |

The board can be viewed for a single day or for the whole conference.

### Screenshots

![The Energy Leaderboard's How to earn points cards and worked example, with the day and Whole conference selector below.](../screenshots/leaderboard.png)

**Figure 1.** The Energy Leaderboard's *How to earn points* cards and worked example, with the day and *Whole conference* selector below.

## 2. Significance

Conference gamification usually rewards maximal activity, which conflicts with sustainable participation. The pace bonus inverts this incentive: staying within one's own energy budget is explicitly rewarded. Because budgets differ between attendees (see [Energy Model](energy-model.md)), an attendee who chooses a low-energy day competes on equal terms with one who chooses a high-energy day. The leaderboard thereby reinforces the application's central value instead of undermining it.

## 3. How to Use

1. Open *Connect → Energy leaderboard*.
2. Choose a day, or *Whole conference*. The choice determines the points, check-in list, and ranking shown.
3. Find your planned sessions for the day, grouped by category, and select *Check in* when you attend.
4. Read *How to earn points* for a worked example.

## 4. Design and Implementation

- Check-ins are recorded on the day the session takes place.
- The pace bonus is computed per day by comparing the energy cost of the checked-in sessions with the attendee's budget.
- Names shown are profile names. Attendees whose name is not a confirmed program name appear as "Attendee" followed by a short code.

## 5. Privacy Considerations

- Scores are linked to hashed device keys.
- Organizers can remove individual entries or empty the board.
- *Delete all my data* removes the attendee's points.
