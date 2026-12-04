# Accessibility and Settings

| Attribute | Value |
|---|---|
| Route | `/settings` |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/app/settings/page.tsx`, `src/components/providers.tsx`, `src/app/globals.css`, `src/components/ui-bits.tsx`, `src/components/delete-my-data.tsx` |

## 1. Definition

The Settings page gathers the attendee's display, reading, pacing, and data preferences. Every setting is stored on the device and takes effect immediately. The page is organized in collapsible groups:

| Group | Settings |
|---|---|
| Profile | Name, topics, and ways to connect (see [Profile and Identity](profile-and-identity.md)) |
| Text size and colors | Text scale (100%, 115%, 130%, 150%), high contrast, light, dark, or system theme |
| Reading and motion | Reduced motion, WCAG text spacing, plain-language summaries, 12- or 24-hour clock |
| Tour guide | Choice of guide character for the [Guided Tour](guided-tour.md) |
| Energy and breaks | Daily energy level. Rest after every 1, 2, or 3 consecutive sessions |
| Comfort | Avoid crowded sessions. Avoid standing sessions |
| Session types | The types of session the attendee wants to attend |
| Notifications | Web Push for organizer announcements and social activity |
| My data | Device sync. *Delete all my data* |

### Screenshots

![The Settings page](../screenshots/settings.png)

**Figure 1.** The Settings page: collapsible *Display & reading* and *Pace & comfort* groups, each summarizing its current values.

![The Home page in dark mode.](../screenshots/home-dark.png)

**Figure 2.** The Home page in dark mode.

## 2. Significance

Accessibility guidelines set a minimum. Attendees differ widely in visual acuity, sensory tolerance, attention, and stamina, and no single presentation suits everyone. User-controlled adaptation is therefore central to inclusive design. The settings let each attendee tailor how information is shown (text, contrast, motion, spacing) and how participation is paced (energy, breaks, comfort). The latter is distinctive to this application: physical and cognitive constraints become planning inputs, not only display options.

## 3. How to Use

1. Open *Settings* from the navigation bar.
2. Expand a group. The collapsed header summarizes its current values.
3. Change a setting. The interface updates at once. No save action is needed.
4. **To erase your data:**
   1. Open *My data → Delete all my data* and confirm.
   2. The application deletes all server-side data linked to the device and clears local storage.
   3. It then reloads the application.

## 4. Design and Implementation

- **Runtime attributes.** Display preferences are applied as attributes on the root element: `data-contrast`, `data-motion`, `data-spacing`, and a root font-size scale. Global CSS layers respond to these attributes. High contrast always overrides the organizer-selected application design.
- **Reduced motion.** Every animation in the application is disabled when either the operating system or the attendee requests reduced motion.
- **Shared primitives.** Interactive primitives in `ui-bits.tsx` use native elements (`button`, `input`, `fieldset`, `dialog`) with a minimum 44-pixel target size and a visible 3-pixel focus outline.

## 5. Conformance and Evaluation

- **Automated testing.** Each view is tested with axe-core against WCAG 2.2 AA rules in light, dark, and mobile configurations and across the organizer-selectable designs. The suites report zero violations.
- **Further measures:**
  - the Atkinson Hyperlegible typeface
  - information never conveyed by color alone
  - live regions for dynamic content
  - a skip link
  - keyboard operation of all features, including the interest map and the tour
- **Limitation.** Automated testing cannot detect every accessibility barrier. Evaluation with disabled attendees remains necessary future work.
