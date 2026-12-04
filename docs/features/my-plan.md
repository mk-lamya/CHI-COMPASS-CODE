# My Plan (Energy-Aware Planner)

| Attribute | Value |
|---|---|
| Route | `/plan` |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/app/plan/page.tsx`, `src/lib/recommend.ts` (`autoPlan`), `src/lib/energy.ts`, `src/components/calendar-menu.tsx`, `src/app/api/calendar/route.ts`, `src/lib/ics.ts` |

## 1. Definition

My Plan is a per-day personal schedule. It combines manually saved sessions with an automatic planner, *Build my day*. The planner selects sessions that match the attendee's interests within a daily energy budget, inserts rest periods, and respects comfort preferences. The resulting plan can be subscribed to from external calendar applications.

### Screenshots

![My Plan after Build my day](../screenshots/my-plan.png)

**Figure 1.** My Plan after *Build my day*: the energy ring shows a complete day, with the *Rebuild my day*, *Change pace & energy*, and *Add to calendar* actions.

![The planned timeline (left), with an automatically inserted break, and suggested sessions (right). Each card shows its energy cost, crowd level, and seating.](../screenshots/my-plan-timeline.png)

**Figure 2.** The planned timeline (left), with an automatically inserted break, and suggested sessions (right). Each card shows its energy cost, crowd level, and seating.

![The planned timeline on a mobile phone.](../screenshots/my-plan-mobile.png)

**Figure 3.** The planned timeline on a mobile phone.

## 2. Significance

Conventional schedulers maximize the number of relevant sessions attended. For many attendees, and especially for people with disabilities, chronic illness, or neurodivergent profiles, this produces unsustainable days. The planner frames scheduling as a **constrained selection problem**:

- **Objective:** topical relevance
- **Constraints:**
  - a personal energy budget
  - minimum rest after a configurable number of consecutive sessions
  - avoidance of busy or standing sessions on request
  - the attendee's chosen session types

The approach follows the "spoon theory" view of energy as a finite daily resource. It makes sustainable participation the default rather than an exception.

## 3. How to Use

1. Open *My plan* from the navigation bar and choose a day.
2. Select *Build my day*. If no interests are recorded yet, the application first opens [Get Started](get-started.md) and returns once the plan is built.
3. Review the vertical timeline. Each entry shows:
   - its time, room, and session type
   - its energy cost, crowd level, and whether attendees typically sit or stand
4. Remove a session, or add sessions from [Explore](explore.md), [What's On Now](whats-on-now.md), or agent answers, using the bookmark control on any session card.
5. Watch for clash notes: a warning appears when two saved sessions overlap.
6. Select *Change pace & energy* to adjust the energy level or break frequency in [Settings](accessibility-and-settings.md).
7. Select *Add to calendar* and choose Google Calendar, Outlook, or Apple Calendar. The calendar application subscribes to a live feed of the chosen sessions. No file is downloaded. Individual sessions can also be added from each session card.

## 4. Design and Implementation

- **Greedy planning** (`autoPlan`). For each distinct start time in the chosen day, the planner considers the non-overlapping candidates that satisfy the attendee's needs. Candidates are ranked by score:
  - topic score
  - plus half the score for "topics to discover"
  - plus a bonus for keynotes

  The planner then adds the best candidate whose cost still fits the remaining budget. After `breakEvery` consecutive sessions (sessions separated by 20 minutes or less), it protects at least 30 minutes of rest.
- **Topic score.** A session's own topics contribute 3, 2, or 1 points by rank. Each contained paper that matches an interest adds 0.5. The score is therefore transparent and explainable.
- **Calendar feed.** `/api/calendar?ids=…` returns an iCalendar document built only from public program data. The link contains only session identifiers.

## 5. Accessibility and Privacy Considerations

- The plan is stored on the device. The calendar feed URL reveals only which public sessions were selected, and only to the calendar service the attendee chooses.
- External calendar services must be able to reach the application's public address, so subscriptions do not work from a local development server.
- Crowd and seating estimates are derived from session type and room capacity. They are approximations, not live measurements.
