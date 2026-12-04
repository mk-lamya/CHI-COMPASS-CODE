# Community (Interest Map, Research Match, Directory)

| Attribute | Value |
|---|---|
| Routes | `/community`, `/community/person?id=` |
| Audience | Attendees seeking people with related work |
| Availability | Enabled by organizers through three independent flags: *Community*, *Research match*, *People directory* |
| Principal files | `src/app/community/page.tsx`, `src/components/community/interest-graph.tsx`, `src/components/community/interest-graph-3d.tsx`, `src/lib/match.ts`, `src/lib/people-search.ts`, `src/app/api/community/route.ts` |

## 1. Definition

Community helps attendees find people whose work relates to theirs. It has three tabs:

1. **People like you.** An interactive interest map, in 2D or 3D, with the attendee at the center. Presenters and opted-in attendees are grouped in clusters by the interest they share most with the attendee.
2. **Research match.** The attendee describes their own work in free text and receives the most similar papers, their sessions, and their authors.
3. **Directory.** A searchable list of presenters by name, institution, country, or world region.

Each presenter has a profile page built only from the published program: affiliation, region, topics, papers with time and room, DOI links, and co-authors.

### Screenshots

![The interest map in 3D view](../screenshots/community-map.png)

**Figure 1.** The interest map in 3D view: one sphere per shared interest around the attendee (*You*), with rotation, tilt, auto-rotation, and zoom controls.

![Research Match](../screenshots/community-research-match.png)

**Figure 2.** Research Match: a free-text description of the attendee's work returns the closest papers, with matched terms highlighted, and *People to talk to*.

![The presenter directory.](../screenshots/community-directory.png)

**Figure 3.** The presenter directory.

## 2. Significance

At a conference with thousands of attendees, the people most relevant to one's work are often unknown and spread across sessions. Topic-level matching is coarse. The free-text research match, based on BM25 ranking, finds related work at the level of specific methods and phenomena.

The spatial map supports exploration and makes the structure of overlapping interests visible. This can encourage contact across clusters as well as within them.

## 3. How to Use

1. Open *Community* from the navigation bar. The item appears when at least one of the three flags is enabled.
2. **People like you:**
   - Zoom with the toolbar, the mouse wheel, or a pinch gesture, and drag to pan.
   - Select a cluster tag to zoom to it.
   - Select a person to open a card with their paper and profile.
   - In 3D view, drag to rotate.
   - All of these interactions are also available from the keyboard.
3. **Research match:** describe your work (for example, "missing modality in recommender systems") and review the matching papers, with matched terms highlighted, and the matching people.
4. **Directory:** search by name or institution, or filter by country or region.
5. **Optional public profile:** publish a small profile (name, institution, country, one-line description, topics, and connection preferences) so that you appear on other attendees' maps.

## 4. Design and Implementation

- **Map layout.** The map uses one cluster per interest, arranged in a ring around the attendee. People within a cluster are placed on a sunflower spiral with the closest matches at the center. Attendees are drawn as rings and presenters as filled dots, so the two kinds differ by shape as well as color.
- **Research match.** BM25 (k1 = 1.4, b = 0.75) over titles, weighted ×3, and abstracts. It uses light stemming, expansion of common HCI and machine-learning abbreviations, and a bonus for matching phrases. It runs entirely on the device.
- **Public profiles.** Stored on the server only after opt-in, and contain no email address or telephone number.

## 5. Privacy Considerations

- Presenter information comes exclusively from the public program.
- The research-match description never leaves the device.
- Attendee profiles appear only after explicit publication and can be removed at any time.

## References

- Robertson, S., and Zaragoza, H. The Probabilistic Relevance Framework: BM25 and Beyond. *Foundations and Trends in Information Retrieval* 3, 4 (2009), 333–389.
