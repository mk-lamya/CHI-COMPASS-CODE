# City Outings

| Attribute | Value |
|---|---|
| Route | `/outings` |
| Audience | Attendees wishing to visit the host city with others |
| Availability | Enabled by organizers (*City outings* flag) |
| Principal files | `src/app/outings/page.tsx`, `src/components/community/outings.tsx`, `src/lib/outings.ts`, `src/app/api/outings/route.ts`, `src/app/api/admin/outings/route.ts` |

## 1. Definition

City Outings lets attendees propose small group visits to historic and cultural sites in the host city, which others can join. An outing specifies:

- the place: one of a curated list for the host city, or "Somewhere else"
- the day, time, and meeting point
- the group size (2–12)
- the walking pace and step-free access
- an optional note

### Screenshots

![The City Outings page.](../screenshots/outings.png)

**Figure 1.** The City Outings page.

## 2. Significance

Many attendees travel alone to an unfamiliar city. Shared outings:

- reduce the isolation and safety concerns of solo exploration
- create informal social contact outside the session format
- connect the conference experience to its location

Stating pace and step-free access in advance makes outings inclusive of attendees with mobility constraints. Because people self-select into groups that match their needs, no one has to explain their constraints.

## 3. How to Use

1. Open *Outings* from the navigation bar. The item appears when the feature is enabled.
2. Browse proposed outings, or the list of recommended places with their descriptions.
3. Select *Join* on an outing with free places. If it overlaps sessions in your plan, the application warns you.
4. To propose an outing, complete the form and publish it. The host can cancel. Members can leave.
5. Optionally add a "How your group can find you" note. Only members of the same outing can see it.
6. Use the outing's group [chat](chats.md) to coordinate.

## 4. Design and Implementation

- **Curated places.** The list is chosen from the program's location: Barcelona for CHI 2026, Pittsburgh for CHI 2027.
- **Dates.** Outing dates must fall between the day before and the day after the conference.
- **Limits.** Each device can host at most five outings, and requests are rate-limited.
- **Moderation.** Organizers can remove outings from the dashboard. Organizers never see participants' contact notes.

## 5. Privacy and Safety Considerations

- Outsiders see only the place, time, and members' first names.
- Device keys are stored only as hashes.
- Safety tips and a map link for the meeting point are shown with every outing.
