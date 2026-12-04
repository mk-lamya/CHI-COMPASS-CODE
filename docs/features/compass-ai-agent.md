# Compass AI Agent (Including Room-Sign Recognition)

| Attribute | Value |
|---|---|
| Entry point | Chat and voice modes of the [Ask Compass Assistant](ask-compass-assistant.md) |
| API | `GET /api/agent` (health), `POST /api/agent` (answer), `GET/POST /api/agent/tools` (tools for n8n) |
| Availability | When the organizer-hosted model server is reachable. Otherwise the assistant falls back to on-device behavior |
| Principal files | `src/lib/agent/agent.ts`, `src/lib/agent/tools.ts`, `src/lib/agent/persona.ts`, `src/lib/agent/ocr.ts`, `src/lib/agent/n8n.ts`, `src/app/api/agent/route.ts` |

## 1. Definition

The Compass AI Agent is a large-language-model (LLM) agent. It answers free-form questions about the conference by calling tools over the program data, rather than relying on the model's own knowledge. Its design follows the InteRecAgent architecture [Huang et al., 2025]. In this architecture:

- an LLM acts as the controller
- recommendation and lookup tools do the retrieval
- tools pass results through a shared *candidate bus*
- a *plan-first* step settles unambiguous requests before the model reasons

The agent also accepts **photographs**, typically of a room sign. The system reads the sign, matches it to a room in the program, and answers with that room's sessions.

### Screenshots

![The chat in which the agent is used. The camera and upload controls attach a photo of a room sign. Open questions are sent to the agent when it is online.](../screenshots/assistant-chat.png)

**Figure 1.** The chat in which the agent is used. The camera and upload controls attach a photo of a room sign. Open questions are sent to the agent when it is online.

## 2. Significance

General-purpose chatbots hallucinate titles, times, and rooms. In a conference setting, such errors directly mislead attendees. Grounding every factual answer in tool output over the official program reduces this risk. The sessions shown in an answer are always real program entries.

Room-sign recognition addresses a common situation at large venues: an attendee stands in front of a door and wants to know what is happening inside, now or later. Photographing the sign is faster than navigating the program, and it is more accessible for attendees who find maps difficult.

## 3. How to Use

1. Open [Ask Compass](ask-compass-assistant.md) and type or speak a question. Examples:
   - "What's on in room 112 on Tuesday?"
   - "What should I attend on Wednesday afternoon?"
   - "Who from Carnegie Mellon is presenting?"
2. To identify a room, select the camera control. Then photograph the room sign or upload an existing photo. A question is optional.
3. Read the answer, which may include:
   - a room badge
   - up to several session cards with *Add to my plan*
   - a *How I found this* section listing the tools used
4. Ask follow-up questions (for example, "And on Thursday?"). The agent receives the recent conversation as context.

## 4. Design and Implementation

**Tools** (`src/lib/agent/tools.ts`):

| Tool | Function |
|---|---|
| `room_sessions` | Hard filter: the sessions in a room, optionally on a day or after a time |
| `search_sessions` | Soft retrieval: BM25 ranking over paper titles (weighted ×3) and abstracts |
| `sessions_at` | Sessions at a given day, time, or part of day, optionally of one type |
| `rank_for_me` | Ranks the current candidates by interests, chosen session types, plan clashes, crowd and seating preferences, and energy cost. Each ranking comes with reasons |
| `session_details` | Topics, papers, and authors of one session |
| `find_people` | Authors and speakers by name or institution, with their sessions |
| `my_plan` | The attendee's saved sessions and the energy they use |
| `conference_info` | Dates, venue, time zone, size, main topics, and accessibility information |

**Execution.**

1. A rule-based *plan-first* step handles unambiguous cases before the LLM runs. For example, a recognized room becomes a `room_sessions` call, and "what suits me" adds `rank_for_me`.
2. The LLM (default Llama 3.1 8B, served by Ollama) can then call further tools for up to five rounds. Candidate session identifiers flow through the bus, so the model never holds the full program.
3. Small talk is answered without tools.

**Photo pipeline.**

1. Tesseract OCR reads the photo on the application server in about 0.3 seconds.
2. If the text clearly names a room, the vision model is skipped.
3. Otherwise, a vision model (Qwen2.5-VL) reads the text.
4. A fuzzy room matcher maps the text to a program room. It handles codes such as "M 217", building prefixes, and named halls.
5. If the matched room has no sessions, or matches only approximately, the agent says so and suggests real alternatives instead of inventing sessions.

**Robustness.**

- Answers that take longer than 20 seconds return a job ticket that the client polls. This prevents proxies from cutting long requests.
- An optional n8n workflow mirrors the agent. The application falls back to its own loop if n8n fails.
- If the model is unavailable but OCR matched a room, the application answers from the tools alone.

## 5. Privacy and Limitations

- **No storage.** Questions, photos, and profile context are processed for one request and are not stored.
- **Minimal profile.** The device sends only preferences (interests, energy level, comfort options, chosen session types, and saved session identifiers), with no name or contact details.
- **Self-hosted models.** Models run on organizer-controlled hardware. No third-party AI API is used.
- **Model limitations.** Small local models plan less reliably than large hosted models. This is why the rule-based plan-first step exists.
- **Program detail.** The program provides times per session, not per talk, and does not identify the presenting author.
- **Next steps.** Planned extensions include an SQL items table, embedding retrieval, and pluggable rankers.

## References

- Huang, X., Lian, J., Lei, Y., Yao, J., Lian, D., and Xie, X. Recommender AI Agent: Integrating Large Language Models for Interactive Recommendations. *ACM Transactions on Information Systems*, 2025.
- Robertson, S., and Zaragoza, H. The Probabilistic Relevance Framework: BM25 and Beyond. *Foundations and Trends in Information Retrieval* 3, 4 (2009), 333–389.
