# Daily Feedback and Problem Reports

| Attribute | Value |
|---|---|
| Routes | `/feedback`, `/report` |
| Entry points | Floating *Report or feedback* button. Links on session cards and in the footer |
| Audience | All attendees (submit). Organizers (review) |
| Availability | Enabled by organizers (*Daily feedback* and *Report a problem* flags, independently) |
| Principal files | `src/app/feedback/page.tsx`, `src/app/report/page.tsx`, `src/components/quick-report.tsx`, `src/app/api/feedback/route.ts`, `src/app/api/reports/route.ts`, `src/components/admin/feedback-reports.tsx`, `src/lib/issues.ts` |

## 1. Definition

This feature provides two anonymous channels from attendees to organizers:

- **Daily feedback.** A short evaluation of each conference day:
  - a rating
  - a judgment of the pace (too much, about right, or too little)
  - what went well (sessions, meeting people, breaks and pace, the venue, accessibility, or the application)
  - an optional comment

  A separate overall evaluation asks how likely the attendee is to recommend CHI (0–10) and how accessible the conference felt (1–5). Attendees can edit their answers.
- **Problem reports.** Reports of an issue in a specific room, with optional details. The categories are:
  - too crowded
  - too hot or too cold
  - audio, video, or captions not working
  - accessibility barrier
  - too noisy
  - cleanliness
  - safety concern
  - something else

### Screenshots

![The Daily Feedback page.](../screenshots/feedback.png)

**Figure 1.** The Daily Feedback page.

![The Report a Problem page.](../screenshots/report.png)

**Figure 2.** The Report a Problem page.

## 2. Significance

Post-conference surveys arrive too late to fix problems during the event, and response rates are often low. Daily, in-the-moment channels let organizers:

- correct issues while they still matter
- observe how the experience changes from day to day

Room-level reports give organizers precise, actionable locations. Attendees with accessibility needs, who are often affected most by environmental problems, gain a direct way to raise them without having to find a staff member.

## 3. How to Use

1. Select the floating *Report or feedback* button and choose *Report a problem* or *Daily feedback*.
2. **Report a problem:**
   1. Choose the room and the type of problem.
   2. Optionally add details, then submit.
   3. *Your reports* shows whether organizers have acknowledged or resolved each report. A notification is also sent if notifications are enabled.
3. **Daily feedback:** rate the day, add an optional comment, and submit. The feedback can be changed later that day.
4. **Overall feedback:** choose *Overall feedback* in the *Report or feedback* menu, or *The whole conference* on the Feedback page. Rate CHI as a whole, state how likely you are to recommend it and how accessible it felt, and suggest what the next CHI should do differently.

## 4. Design and Implementation

- **Review.** Organizers review submissions in the *Feedback* and *Reports* tabs of the [Organizer Dashboard](organizer-dashboard.md). Reports can be filtered by status (not solved, solved, all), acknowledged, and resolved.
- **Status updates.** When an organizer acknowledges or resolves a report, a push notification goes to the reporting device. The device is referenced only by a hash that is hidden from organizers.

## 5. Privacy Considerations

- Feedback and reports are anonymous. Organizers see no names or device identifiers.
- Reports are linked to the reporting device only so that status updates can be delivered.
