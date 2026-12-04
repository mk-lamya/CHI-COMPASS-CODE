# Home

| Attribute | Value |
|---|---|
| Route | `/` |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/app/page.tsx`, `src/components/countdown.tsx`, `src/components/energy-ui.tsx`, `src/components/connect/home-leaderboard.tsx` |

## 1. Definition

The Home page is the application's landing view and daily overview. It brings together the information an attendee most often needs at a glance:

- a countdown to the conference (or to its opening, if it has passed)
- the attendee's remaining energy for the day
- the next planned session, or an invitation to build a plan
- a daily serendipitous recommendation ("Something different")
- prompts for any social features that organizers have enabled
- an optional compact energy leaderboard

### Screenshots

![The Home page on a desktop display, showing the CHI 2027 hero banner, the What's on now action, and cards for the enabled social features.](../screenshots/home.png)

**Figure 1.** The Home page on a desktop display, showing the CHI 2027 hero banner, the *What's on now* action, and cards for the enabled social features.

![The Your day panel after a plan has been built](../screenshots/home-your-day.png)

**Figure 2.** The *Your day* panel after a plan has been built: the energy ring indicates that the daily budget is fully planned, alongside the planned sessions.

![The Home page on a mobile phone (390 px wide), with the bottom navigation bar.](../screenshots/home-mobile.png)

**Figure 3.** The Home page on a mobile phone (390 px wide), with the bottom navigation bar.

## 2. Significance

Conference applications commonly open on a long, undifferentiated schedule, which raises the cognitive cost of the most frequent question attendees ask: *what should I do next?* The Home page shortens this path. Its content adapts to the attendee's state:

- A **new attendee** sees a prominent invitation to complete [Get Started](get-started.md).
- A **returning attendee** sees the next session and a link to [What's On Now](whats-on-now.md).

Showing remaining energy on the landing view reinforces the application's central premise: attention and stamina are limited resources that deserve explicit planning (see [Energy Model](energy-model.md)).

## 3. How to Use

1. Open the application. The hero banner, derived from the official CHI 2027 artwork, greets the attendee.
2. **First visit.** Select *Get started* to begin onboarding, or open *Ask Compass* to set up by chat or voice.
3. **After onboarding.** Read the *Your day* panel:
   - The energy ring shows the budget left "to enjoy" for the day.
   - The next session appears with its time and room.
4. Select *What's on now* to see sessions in progress and starting soon.
5. Use the *Something different* card to discover a session outside your usual topics.
6. If organizers have enabled social features, use the feature cards (*Meet your community*, *Explore the city together*) to reach them.

## 4. Design and Implementation

- **Layouts.** The organizer chooses one of three Home layouts, which apply to all attendees through shared settings:
  - *banner*: the countdown sits inside the hero
  - *strip*: the countdown sits centered below the hero (the default)
  - *none*: no countdown
- **Countdown.** The countdown supports seven animation styles: fade, blur, bar, highlight, odometer, flip, and none. Organizers select one in the [Organizer Dashboard](organizer-dashboard.md).
- **Screen readers.** The ticking digits are hidden from assistive technology (`aria-hidden`). A screen-reader-only sentence states the remaining days, hours, and minutes, so the content does not announce every second.
- **Hydration.** All time-dependent content renders only after the client mounts, which avoids server/client mismatches.

## 5. Accessibility and Privacy Considerations

- All animations stop when the attendee or the operating system requests reduced motion.
- The energy ring exposes `role="meter"` with an accessible value and label.
- All Home content is computed on the device from the public program and the attendee's local store. Nothing personal is transmitted.
