# Organizer Dashboard

| Attribute | Value |
|---|---|
| Routes | `/admin`, `/admin/login` |
| Audience | Conference organizing team and conference chair |
| Availability | Organizer accounts only. Protected by `src/proxy.ts` |
| Principal files | `src/app/admin/page.tsx`, `src/app/admin/login/page.tsx`, `src/lib/admin-auth.ts`, `src/lib/organiser-store.ts`, `src/components/step-up.tsx`, `src/lib/settings-store.ts`, `src/lib/demo.ts`, `src/components/admin/` |

## 1. Definition

The Organizer Dashboard is the operational interface for the conference team. It provides:

- forecasts of room demand
- planning of access services
- anonymous attendee feedback and reports
- moderation of social features
- announcements and help chats
- centralized control of the attendee application's configuration

It is organized in eleven tabs:

| Tab | Purpose |
|---|---|
| Overview | Summary statistics |
| Room demand | Forecast attendance per room and time window, with room-swap suggestions for overflowing sessions |
| Access & inclusion | Anonymous totals of shared access needs and the sessions planned by attendees with each need |
| Attendees | Pseudonymous attendee list with a check-in demonstration |
| Announcements | Compose and remove announcements (see [Announcements and Notifications](announcements-and-notifications.md)) |
| Feedback | Daily feedback results |
| Reports | Problem reports with status workflow |
| Outings | Review and removal of [city outings](city-outings.md) |
| Boards | Moderation of Q&A, meetups, icebreakers, and group chats. Icebreaker selection. Confirmed names |
| Help chats | [Talk to an Organizer](talk-to-an-organizer.md) conversations and team availability |
| App controls | Chair only: application design, Home layout, countdown animation, color palettes, automatic announcements, and optional feature flags |

**Roles.**
- **Conference chair:** sees all eleven tabs and holds every permission of a team member. The chair has an availability status, can be assigned help chats and reply in them, and can publish announcements. The chair can also read every help chat and set members' statuses.
- **Team members:** see every tab except *Overview*, *Access & inclusion*, *Outings*, and *App controls*.
- **Outings:** view-only for the chair. Outings belong to the attendees who organize them, so no organizer can remove them.
- **Enforcement:** the server applies the same rules. The outings and access-needs endpoints answer only the chair, and outings have no delete operation.

### Screenshots

![The organizer sign-in page. Attendees never need an account. Only the organizing team signs in here.](../screenshots/admin-login.png)

**Figure 1.** The organizer sign-in page. Attendees never need an account. Only the organizing team signs in here.

## 2. Significance

Organizers make consequential decisions under time pressure, such as which sessions need larger rooms or where to place captioners and interpreters. They usually do so with little evidence. The dashboard provides decision support while respecting attendee privacy: it uses **anonymous aggregates** and **synthetic data** rather than individual records.

Centralized application controls let each conference adapt the attendee experience (visual design, enabled social features) to its own culture and moderation capacity, without code changes.

## 3. How to Use

1. **Create an account.** Open `/admin/login` and select *Create account*. Provide:
   - a name and email address
   - a strong password: at least 12 characters, with uppercase, lowercase, numbers, and symbols
   - the organizer access code

   Confirm the account with the six-digit code sent by email.
2. **Sign in** with email and password. *Forgot your password?* resets it with an emailed code.
3. **Browse tabs** freely.
4. **Confirm changes.** Any change that affects attendees requires a six-digit code sent to your email. A confirmed code allows changes for 10 minutes.
5. **Application controls (chair only).** In *App controls*, choose:
   - the attendee design: Compass, Editorial, Sunrise, Hearth, or Depth
   - the Home layout and countdown animation
   - which optional features are enabled

   Changes reach every attendee within about 15 seconds, without a reload.

## 4. Design and Implementation

**Authentication and authorization:**

- Passwords are hashed with scrypt.
- Sessions use HMAC-signed, HTTP-only, same-site cookies that last eight hours.
- Failed attempts are throttled.
- Verification and change codes are stored only as SHA-256 hashes and are single-use with limited attempts.
- The chair is designated by the `CHAIR_EMAIL` setting. Only the chair can change application settings. The server enforces this.

**Shared settings.** Settings are stored in MongoDB, validated on the server, and polled by attendee clients.

**Demand forecasting.** Room demand and the Overview are computed from **3,200 synthetic attendees** (fixed seed 2027) with randomly assigned interests. For each attendee and time window, a softmax over topic match and attendance probability gives the likelihood of choosing each session. The forecasts therefore demonstrate the method and are labeled as synthetic. They do not describe real attendees.

## 5. Privacy and Limitations

- Organizers never see attendees' plans, profiles, or device identifiers. They see only aggregates, anonymous submissions, and moderated public content.
- **Access-need totals** come from opt-in, anonymous submissions. Counts from one to four are shown as "fewer than 5" to prevent re-identification.
- **Synthetic forecasts.** Forecasts are based on synthetic data until real, aggregate signals (for example, anonymous plan counts) become available during the conference.
