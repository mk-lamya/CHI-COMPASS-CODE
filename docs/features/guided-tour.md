# Guided Tour

| Attribute | Value |
|---|---|
| Entry point | *Take a quick tour* in Ask Compass. *Take the tour* in Settings. The chat request "show me around" |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/components/tour.tsx`, `src/lib/tour.ts`, `src/components/tour-guides.tsx` |

## 1. Definition

The Guided Tour is an interactive, multi-page walkthrough. An animated guide character moves across the interface, spotlights each key element, and explains its purpose in a short speech bubble. The tour adapts to the current configuration: steps for features the organizers have not enabled are omitted.

### Screenshots

![The first step of the guided tour](../screenshots/tour.png)

**Figure 1.** The first step of the guided tour: the *Compass* guide character spotlights the hero banner, with the step counter, *Skip tour*, and *Next* controls.

## 2. Significance

Feature-rich applications risk leaving their most useful functions undiscovered. A contextual tour shows each function where it lives, which supports the attendee's spatial memory of the interface, and it takes about a minute. Attendees can also choose the character that guides them, which adds a playful element of personalization and improves engagement with onboarding content.

## 3. How to Use

1. Start the tour from *Ask Compass → Take a quick tour*, from *Settings → Tour guide → Take the tour*, or by asking the assistant to "show me around".
2. Read each step. The application navigates between pages automatically.
3. Move forward with the arrow button, backward with *Back*, or use the keyboard arrow keys. Press Escape or select *Skip* to end the tour.
4. To change the guide, open *Settings → Tour guide* and choose one of the available characters, each shown with a preview.

## 4. Design and Implementation

- Steps are declared in `src/lib/tour.ts`. Each step has:
  - a route and a target element (`data-tour` attribute)
  - text, which may depend on the selected application design
  - an optional condition on enabled features or the Home layout
- **Missing targets.** Steps whose target does not appear within two seconds are skipped. The counter ("Step x of N") reflects only active steps.
- **Spotlight.** The spotlight is drawn as a cutout shadow around the measured target. It re-measures after layout shifts using a `ResizeObserver`.

## 5. Accessibility Considerations

- The tour is a modal dialog (`role="dialog"`, `aria-modal`). Focus moves to the primary control, and all actions are available from the keyboard.
- The guide's movement and character animations stop under reduced motion.
