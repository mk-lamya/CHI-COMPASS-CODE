# Energy Model

| Attribute | Value |
|---|---|
| Scope | Cross-cutting (Home, My Plan, session cards, leaderboard, agent) |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/lib/energy.ts`, `src/components/energy-ui.tsx`, `src/components/ui-bits.tsx` (`EnergyRing`) |

## 1. Definition

The Energy Model assigns every session an **energy cost** and every attendee a **daily energy budget**. The planner, session cards, and recommenders use these values to help attendees pace their participation.

| Session type | Cost | Rationale |
|---|---|---|
| Break | 0 | Recovery |
| Keynote or plenary | 1 | Listening to a single speaker while seated |
| Other (short or light) | 1 | Low demand |
| Paper talks | 2 | Sustained focus across several talks |
| Meet-up or panel | 2 | Social interaction with new people |
| Workshop or course | 3 | Continuous active work and discussion |
| Posters and demos | 3 | Standing, walking, and conversation in a busy hall |

| Daily energy level | Budget |
|---|---|
| Low | 4 |
| Medium | 6 |
| High | 8 |

Each session also receives a **crowd estimate** (usually calm, moderately busy, or busy and loud) and a **seating estimate** (mostly seated or mostly standing).

### Screenshots

![Energy, crowd, and seating labels on session cards (for example, "Energy 1 · Busy room · You sit" for a keynote).](../screenshots/my-plan-timeline.png)

**Figure 1.** Energy, crowd, and seating labels on session cards (for example, "Energy 1 · Busy room · You sit" for a keynote).

![The energy ring on Home, showing that the day's budget of 6 is fully planned.](../screenshots/home-your-day.png)

**Figure 2.** The energy ring on Home, showing that the day's budget of 6 is fully planned.

## 2. Significance

Attention, sensory tolerance, and physical stamina are limited. Conference tools rarely model them. Making energy explicit has three benefits:

1. Attendees can make informed trade-offs, for example preferring a keynote over a poster session on a low-energy day.
2. The planner can produce sustainable schedules by construction (see [My Plan](my-plan.md)).
3. The application can frame rest positively. The energy ring shows what is left "to enjoy" rather than warning about overuse, and it congratulates the attendee for staying within the budget.

The model is intentionally simple: fixed integer costs by session type, identical for every attendee. This keeps it predictable and easy to explain, which matters more for user trust than numerical precision.

## 3. How to Use

1. Choose a daily energy level in [Get Started](get-started.md) or in *Settings → Energy and breaks*.
2. Read the energy pill on any session card (for example, "Energy 2"), together with the crowd and seating labels.
3. Follow the energy ring on [Home](home.md) and [My Plan](my-plan.md), which shows the remaining budget for the selected day.
4. Consult the energy table in Get Started or My Plan for an explanation of each cost.

## 4. Design and Implementation

- `traits(session, program)` derives a session's kind, energy cost, crowd level, standing estimate, and duration from its type and room.
- The budgets (`ENERGY_BUDGET`) and costs (`ENERGY_COST`) are constants. Changing them changes the planner, the ring, and the [Energy Leaderboard](energy-leaderboard.md) pace bonus consistently.
- Almost all CHI sessions last about 90 minutes, so session type, rather than duration, determines cost.

## 5. Limitations

The costs are a design estimate ordered by expected demand: listening < concentrating or socializing < hands-on or standing activity. They are not empirical measurements. Future work includes calibrating the costs against attendee self-reports and allowing personal adjustments.

## References

- Miserandino, C. The Spoon Theory. *ButYouDontLookSick.com*, 2003.
