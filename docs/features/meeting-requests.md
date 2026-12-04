# Meeting Requests

| Attribute | Value |
|---|---|
| Routes | `/meet`, `/meet/offers` |
| Audience | Attendees offering or seeking collaboration, mentoring, internships, or jobs |
| Availability | Enabled by organizers (*Meeting requests* flag) |
| Principal files | `src/app/meet/page.tsx`, `src/app/meet/offers/page.tsx`, `src/app/api/meet/route.ts`, `src/lib/meet-pick.ts` |

## 1. Definition

Meeting Requests is an opt-in marketplace for structured one-to-one meetings:

- Attendees **list themselves as open to** one or more kinds of meeting: collaboration, internship, job, mentoring, or other.
- Other attendees **send a request** with a message and an optional proposed time.
- Contact details are revealed to both parties **only when a request is accepted**.

### Screenshots

![Meeting Requests, with tabs for people open to meet, requests received, requests sent, and the attendee's own offer.](../screenshots/meeting-requests.png)

**Figure 1.** Meeting Requests, with tabs for people open to meet, requests received, requests sent, and the attendee's own offer.

## 2. Significance

Many valuable conference encounters, especially mentoring of students and early-career researchers, depend on informal access to senior researchers. Such access is unevenly distributed. Explicit "open to" listings make availability visible and lower the barrier for people without existing networks.

Deferring the exchange of contact details until acceptance protects recipients from unsolicited contact. The *Choose the best for me* function helps recipients handle many requests without relying on name, gender, country, or reputation.

## 3. How to Use

1. **To offer meetings:**
   1. Open *Connect → Meeting requests*.
   2. Select the kinds of meeting you are open to and add a contact method.
   3. Publish. *My offers* shows how others see your listing.
2. **To request a meeting:**
   1. Browse the people who are open to meetings.
   2. Open the request form, choose the kind of meeting, write a message, and optionally suggest a time.
3. **To respond:**
   1. Open the inbox, which is grouped by kind.
   2. Optionally select *Choose the best for me* to rank requests by fit.
   3. Accept or decline each request. Accepting reveals both parties' contact details and opens a private [chat](chats.md).
4. Turn on notifications to learn about new requests and replies immediately.

## 4. Design and Implementation

- **Ranking on the device.** *Choose the best for me* runs on the recipient's device (`rankRequests`). It awards points when a request:
  - mentions one of the recipient's papers
  - shares their topics
  - uses distinctive vocabulary close to their work, weighted by how rare each word is in the program
  - explains its purpose in detail or proposes a time

  It deducts points for very short messages and for identical messages sent to several people.
- **Transparency.** Every score comes with its reasons. Requests are never accepted or declined automatically.
- **Contact storage.** Contact details are stored on the server but returned only to the two parties of an accepted request.

## 5. Privacy and Fairness Considerations

- The ranking never uses names, gender, country, or prominence.
- *Delete all my data* removes the attendee's listing, requests, and the related private chats.
