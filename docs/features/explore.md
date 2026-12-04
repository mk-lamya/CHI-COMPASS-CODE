# Explore (Serendipitous Discovery)

| Attribute | Value |
|---|---|
| Route | `/explore` |
| Audience | All attendees |
| Availability | Always enabled |
| Principal files | `src/app/explore/page.tsx`, `src/lib/recommend.ts` (`serendipity`, `steppingStones`) |

## 1. Definition

Explore helps attendees discover sessions they would not find through keyword search alone. It has four tabs:

1. **Surprise me.** A small daily selection of sessions from outside the attendee's interests, chosen for being both unexpected and likely relevant.
2. **Stepping stones.** Sessions that combine one of the attendee's topics with a topic they have not chosen, which bridges familiar work and new areas.
3. **Topics.** The 28-topic taxonomy grouped by category, with a category filter and session counts.
4. **Search.** Free-text search over session names, paper titles, and author names and institutions.

### Screenshots

![The Surprise me tab, drawing from the attendee's chosen topic to discover (Fabrication & Making), with an explanation and a Shuffle action.](../screenshots/explore-surprise.png)

**Figure 1.** The *Surprise me* tab, drawing from the attendee's chosen topic to discover (Fabrication & Making), with an explanation and a *Shuffle* action.

![The Stepping stones tab](../screenshots/explore-stepping-stones.png)

**Figure 2.** The *Stepping stones* tab: sessions that link one of the attendee's topics to a new one.

![The Topics tab, with topics grouped by category.](../screenshots/explore-topics.png)

**Figure 3.** The *Topics* tab, with topics grouped by category.

## 2. Significance

Personalized recommenders tend to reinforce existing interests, a phenomenon often described as a filter bubble. At a multidisciplinary venue such as CHI, encounters with adjacent fields are among the main benefits of attending. Explore operationalizes **serendipity**, commonly defined as recommendations that are relevant, novel, and unexpected [Kotkov et al., 2016].

The recommenders were evaluated offline on 1,993 real authors who published at both CHI 2025 and CHI 2026. Each author's 2025 topics formed the profile. Topics that appeared only in their 2026 papers counted as relevant but unexpected.

| Recommender | Metric | Result | Random baseline |
|---|---|---|---|
| Surprise me | SER@3 | 33.5% | 22.1% |
| Stepping stones | SER@12 | 19.3% | (not reported) |

## 3. How to Use

1. Open *Explore* from the navigation bar.
2. **Surprise me.** Review today's picks. The selection changes daily, and each card explains why it was suggested. If you chose "topics to discover" in Get Started, surprises come from those topics.
3. **Stepping stones.** Browse sessions grouped by the new topic they introduce. Each card shows which known topic connects it to your interests.
4. **Topics.** Expand a category, select a topic, and browse its sessions.
5. **Search.** Type part of a title, session name, author, or institution.
6. Use the bookmark control on any session card to add it to [My Plan](my-plan.md).

## 4. Design and Implementation

- **Topic affinity.** The cosine co-occurrence of two topics on the same paper, computed once per program.
- **Surprise relevance.** For each new topic of a session (and of its papers), the system takes the strongest affinity to any of the attendee's topics. It then normalizes the sum by the square root of the number of new topics.
- **Surprise me.**
  1. Build a candidate pool: sessions outside the attendee's interests (or within their "topics to discover"), restricted to talks, workshops, and social sessions unless the attendee chose other types.
  2. Shortlist the most relevant candidates by surprise relevance.
  3. Draw a deterministic daily sample using a seeded hash, so the picks are stable within a day and vary across days.
- **Stepping stones.**
  1. Keep sessions that share one of the attendee's topics and introduce at least one new topic.
  2. Rank sessions whose leading topic is new first, then by surprise relevance.
  3. Allow at most three sessions per new topic, so the results point in different directions.

## 5. Privacy Considerations

All computation runs on the device using the public program and the locally stored interests.

## References

- Kotkov, D., Wang, S., and Veijalainen, J. A Survey of Serendipity in Recommender Systems. *Knowledge-Based Systems* 111 (2016), 180–192.
