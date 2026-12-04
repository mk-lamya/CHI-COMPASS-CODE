# What's On Now

| Attribute | Value |
|---|---|
| Route | `/now` |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/app/now/page.tsx`, `src/components/kind-group.tsx`, `src/components/kind-filter.tsx` |

## 1. Definition

What's On Now lists the sessions currently in progress and those starting next, grouped by category (keynote, paper talks, workshop, posters, and so on). The view refreshes every minute.

### Screenshots

![What's On Now, listing sessions in progress and starting next, grouped by category.](../screenshots/whats-on-now.png)

**Figure 1.** What's On Now, listing sessions in progress and starting next, grouped by category.

## 2. Significance

During the conference, attendees frequently decide on the spot. They may have left a session early, be between rooms, or have skipped planning entirely. A time-anchored view answers the immediate question, *what can I join right now?*, without requiring a plan. Grouping by category lets the attendee filter by the kind of experience they currently have energy for, rather than scanning a flat list.

## 3. How to Use

1. From [Home](home.md), select *What's on now*, or navigate to `/now`.
2. Read the *On now* and *Next* sections. Each session card shows its room, time, energy cost, and crowd level.
3. Use the *Session types* menu to show only certain categories, or select *Show all*.
4. Add a session to [My Plan](my-plan.md) with the bookmark control.

## 4. Design and Implementation

- The page recomputes its lists once per minute from the in-memory program index.
- **Outside the conference dates**, the page previews the same time of day on the first conference day and states this explicitly. The feature therefore remains demonstrable before and after the event.

## 5. Accessibility and Privacy Considerations

- Category groups are headed sections. The type filter uses native form controls.
- The view uses only public program data and the device clock.
