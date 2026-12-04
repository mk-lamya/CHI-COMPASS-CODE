# Profile, QR Interest Card, and Author Verification

| Attribute | Value |
|---|---|
| Routes | `/card` (profile), `/card/view` (shared card), `/settings` (profile box) |
| Audience | All attendees. Verification applies to authors and keynote speakers |
| Availability | Always enabled. The profile unlocks the [Connect](connect.md) features |
| Principal files | `src/app/card/page.tsx`, `src/lib/card.ts`, `src/components/card-fields.tsx`, `src/components/name-field.tsx`, `src/components/email-verify.tsx`, `src/components/access-needs.tsx`, `src/lib/identity.ts`, `src/app/api/identity/` |

## 1. Definition

The Profile records how an attendee presents themself to others:

- **Full name.** Either a name chosen from the program's list of authors and speakers, or the attendee's own name ("I'm not in the program").
- **Gender.** Male, female, or unspecified.
- **"Ask me about".** A one-line description of the attendee's work.
- **Topics.** Up to five, taken from the attendee's interests.
- **Ways to connect.** Preferences such as "I prefer written / text chat", "Let's talk somewhere quiet", or "Please ask before handshakes or hugs".
- **Access needs** (optional).

The profile can be shared as a **QR interest card**. Scanning another attendee's card shows the interests the two people share and sessions both might enjoy.

**Author verification** lets attendees who choose a program name prove that they control that author's identity.

### Screenshots

![The Profile page](../screenshots/profile.png)

**Figure 1.** The Profile page: the *I'm not in the program* option, full name, gender, *Ask me about*, interests, and the QR code that shares the interest card.

## 2. Significance

Conventional badges communicate name and affiliation but not *how* a person prefers to interact. Stating interaction preferences explicitly helps people who find unstructured networking difficult: neurodivergent attendees, non-native English speakers, and people with sensory or mobility needs. It also helps others approach them respectfully.

Linking profiles to program authors lets others see a person's published work, which gives conversations a substantive starting point. Verification is necessary because, without accounts, anyone could otherwise claim any author's name.

## 3. How to Use

1. Open *Settings → Profile* or *Connect → Profile*.
2. **If you are in the program:**
   - Type your name and choose it from the suggestions.
   - Confirm it using one of the offered methods (Section 4).
   - Otherwise, check *I'm not in the program* and enter your own name.
3. Choose a gender option and complete *Ask me about*. Suggestions come from your own papers, your topics, and common phrases in CHI titles.
4. Select your preferred ways to connect.
5. Optionally declare access needs and choose *Share anonymously* (Section 5).
6. To share the card, display its QR code. Another attendee scans it with their camera to view your card and see what you have in common.

## 4. Design and Implementation

**Card encoding.** The interest card is encoded in the URL fragment (after `#`), which browsers do not send to servers. Viewing a shared card therefore involves no server request.

**Author verification methods.** An author can confirm a program name in any of these ways:

1. **ORCID sign-in.** The ORCID iD must be one that ACM deposited with Crossref for the author's paper.
2. **ORCID record code.** A one-time code placed temporarily on the author's public ORCID record.
3. **Institutional email.** A six-digit code sent to a work address at the author's institution that is built from the author's name.
4. **Registration list.** An optional list imported by organizers.

Only a keyed fingerprint of the email address and its domain are stored. Codes expire after 10 minutes, allow five attempts, and are rate-limited per device, address, and network.

**Name enforcement.** Server routes for chats, meetings, meetups, outings, Q&A, community, and the leaderboard refuse program names that have not been confirmed by the device that uses them.

## 5. Privacy and Limitations

- The profile is stored on the device. It leaves the device only when the attendee uses a Connect feature that requires it.
- **Access needs** are shared only after explicit opt-in. They are stored under a separate hash, so they cannot be linked to other data. They are deleted one week after the conference.
- **Strength of verification.** Verification proves control of an ORCID record or an institutional mailbox, not legal identity. Two people with the same name at the same institution cannot be distinguished by email alone.
