# Get Started (Onboarding Guide)

| Attribute | Value |
|---|---|
| Route | `/start` |
| Audience | All attendees, especially first-time attendees |
| Availability | Always enabled |
| Principal files | `src/app/start/page.tsx`, `src/components/chi-day.tsx`, `src/components/card-fields.tsx`, `src/components/access-needs.tsx` |

## 1. Definition

Get Started is a six-step guided onboarding process. It introduces the structure and conventions of the CHI conference and records the attendee's preferences. The six steps are:

1. **Welcome.** States whether the attendee has attended CHI before.
2. **Session types.** Explains each type of session and its typical energy cost.
3. **A day at CHI.** Shows a real timetable of a conference day, with a day picker and opening and closing times.
4. **Your interests.** Lets the attendee choose topics from the 28-topic taxonomy, plus up to three topics to discover outside their field.
5. **Your pace.** Records a daily energy level and comfort preferences.
6. **Your profile.** Collects optional profile fields and optional access needs.

On completion, the guide builds a starter plan for the first conference day and presents a **personalized welcome message** (`src/components/welcome-message.tsx`). The message greets the attendee by first name and distinguishes first-time from returning attendees. It summarizes:
- their interests
- the size and opening session of their first day
- their chosen pace and the topics they want to discover

It closes with an invitation to open the plan or take the guided tour.

### Screenshots

![The first step of the onboarding guide, with the six-step progress indicator.](../screenshots/get-started.png)

**Figure 1.** The first step of the onboarding guide, with the six-step progress indicator.

![The Session types step, which explains each type of session and gives the number of sessions of each type in the program.](../screenshots/get-started-session-types.png)

**Figure 2.** The *Session types* step, which explains each type of session and gives the number of sessions of each type in the program.

## 2. Significance

Newcomers often find CHI's scale and unwritten conventions overwhelming. These conventions include moving between paper sessions, the expectations of poster halls, and the role of social events. The guide addresses this in two ways:

- It turns implicit community knowledge into explicit, concise instruction, presented in an "Unwritten rules" section.
- It gathers the minimum information the planner and recommenders need. This addresses the cold-start problem: personalized recommendations become possible from the attendee's first minute of use, with no interaction history.

The *been before* path skips the introductory steps, so experienced attendees can configure the application quickly.

## 3. How to Use

1. From [Home](home.md), select *Get started*. Alternatively, ask the [Ask Compass Assistant](ask-compass-assistant.md) to "set me up".
2. Move between steps with the step indicator or the *Next* and *Back* controls. Every step heading is directly selectable.
3. In *Your interests*:
   - Select the topics you care about.
   - Optionally select up to three topics to discover. Topics already chosen as interests appear disabled, labeled "Your interest".
4. In *Your pace*, choose a daily energy level (low, medium, or high) and state whether to avoid crowded or standing sessions.
5. In *Your profile*:
   - Optionally enter a name, an "Ask me about" line, and preferred ways of being approached.
   - Optionally declare access needs and choose whether to share them anonymously with organizers.
6. Check *Use what I entered to personalize my CHI*. The box states that the answers are used to recommend sessions and people, build the plan, and ease the attendee's experience. That they stay on the device unless a sharing feature is used. And that they can be changed or deleted in Settings. *Build my first day* remains disabled until the box is checked, and the time of consent is stored on the device.
7. Select *Build my first day*. The application builds a plan for the first day and shows the welcome message.
8. From the welcome message, select *Open my first day* to go to [My Plan](my-plan.md), or *Show me around* to start the [Guided Tour](guided-tour.md).

All answers can be changed later in [Settings](accessibility-and-settings.md) or [Profile](profile-and-identity.md).

## 4. Design and Implementation

- Answers are written immediately to the device-local store (`src/lib/store.ts`), so leaving the guide partway loses nothing.
- The timetable in step 3 is generated from the actual program data, not illustrative content.
- Completing the guide sets an `onboarded` flag. The Home page then switches from the onboarding invitation to the daily overview.

## 5. Accessibility and Privacy Considerations

- Each step is a labeled region with a programmatic heading. Choices use native radio and checkbox inputs within fieldsets.
- All answers stay on the device.
- Access needs leave the device only if the attendee opts in to anonymous sharing (see [Profile and Identity](profile-and-identity.md)).
