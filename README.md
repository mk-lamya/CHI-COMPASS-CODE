# CHI Compass

**An accessible, energy-aware conference companion for the ACM CHI Conference on Human Factors in Computing Systems.**

CHI Compass is an entry to the [CHI 2027 Digital Experience Competition](https://chi2027.acm.org/digital-experience-competition/), whose theme invites participants to "reimagine what it means to experience CHI" before, during, and after the conference. The application helps attendees plan a program that fits their energy and needs, find work outside their own subfield, and connect with other attendees in ways they choose. It also gives organizers anonymous, aggregate insight into demand and access needs.

![CHI Compass Home page](docs/screenshots/home.png)

**Figure 1.** The Home page on a desktop display.

| My Plan | Explore | Ask Compass (phone) |
|---|---|---|
| ![Energy-aware day plan](docs/screenshots/my-plan-timeline.png) | ![Surprise me recommendations](docs/screenshots/explore-surprise.png) | ![Ask Compass assistant on a phone](docs/screenshots/assistant-mobile.png) |

**Figure 2.** Three core features:
- **My Plan:** an energy-aware day with an automatically inserted break.
- **Explore:** serendipitous *Surprise me* picks.
- **Ask Compass:** the conversational assistant on a mobile phone.

The screenshots use the CHI 2026 program with a demo attendee. Every feature document in [`docs/features/`](docs/features/) contains its own figures.

---

## Table of Contents

1. [Motivation](#1-motivation)
2. [Design Principles](#2-design-principles)
3. [Feature Overview](#3-feature-overview)
4. [System Architecture](#4-system-architecture)
5. [Data Sources and Processing](#5-data-sources-and-processing)
6. [Privacy and Data Protection](#6-privacy-and-data-protection)
7. [Accessibility](#7-accessibility)
8. [Installation and Operation](#8-installation-and-operation)
9. [Configuration](#9-configuration)
10. [Testing and Evaluation](#10-testing-and-evaluation)
11. [Project Structure](#11-project-structure)
12. [Limitations and Future Work](#12-limitations-and-future-work)
13. [Third-Party Software and Models](#13-third-party-software-and-models)
14. [License and Attribution](#14-license-and-attribution)
15. [References](#15-references)

---

## 1. Motivation

CHI is one of the largest venues in human-computer interaction, with several thousand attendees and, in its 2026 edition, 447 sessions and 2,782 contributions over five days. Several difficulties recur at conferences of this scale:

- **Cognitive and physical fatigue.** Back-to-back sessions, crowded rooms, and standing poster halls drain attendees. The effect is greater for attendees with disabilities, chronic conditions, or neurodivergent profiles.
- **Information overload.** Conventional program applications present a long chronological list. They do little to help attendees decide what to attend or to find relevant work beyond their own keywords.
- **The "filter bubble" of familiar topics.** Attendees tend to stay inside their own subfield, which reduces the serendipitous encounters that make conferences valuable.
- **Barriers to social connection.** First-time attendees, early-career researchers, and people who prefer non-verbal or low-stimulation interaction often find networking difficult.
- **Limited organizer insight.** Organizers usually lack timely, privacy-preserving signals about room demand and access needs.

CHI Compass treats these as design problems. The four judging criteria weighted most heavily in the competition (user experience, novelty, inclusion and accessibility, and relevance to CHI) correspond directly to the features described below.

## 2. Design Principles

The system follows five principles:

1. **Energy as a first-class resource.** Every session has an explicit energy cost, and every attendee has a daily budget (see [Energy Model](docs/features/energy-model.md)).
2. **Privacy by default.** Personal preferences, plans, and profiles stay on the attendee's device. Server-side storage holds only opt-in social data, keyed by hashed device identifiers (see [Section 6](#6-privacy-and-data-protection)).
3. **No accounts for attendees.** The application works at a public URL without sign-in, as the competition requires. Only organizers have accounts. This choice also makes the application much easier to use. A sign-up and sign-in flow would add complexity at the very first contact: the attendee would face forms, passwords, and confirmation emails before seeing any benefit, and would perceive the application as one more set of steps rather than as help. Without accounts, attendees reach their personalized program within a minute of opening the link.
4. **Accessibility beyond compliance.** The interface targets WCAG 2.2 AA and adds user-controlled accommodations: text scaling, high contrast, reduced motion, text spacing, and plain language.
5. **Graceful degradation.** Every feature that depends on an AI model or network service has a deterministic, on-device fallback.

## 3. Feature Overview

Each feature has a dedicated document in [`docs/features/`](docs/features/). Each document defines the feature, discusses its significance, and explains its use.

### 3.1 Core attendee features

| Feature | Route | Description |
|---|---|---|
| [Home](docs/features/home.md) | `/` | Daily overview with the next session and the remaining energy budget. A countdown to the conference appears if the organizers choose to show it |
| [Get Started](docs/features/get-started.md) | `/start` | Six-step onboarding guide to CHI and to the attendee's own needs |
| [My Plan](docs/features/my-plan.md) | `/plan` | Builds a personal schedule for each day from the attendee's interests, within their daily energy and with rest breaks. The plan can be added to Google Calendar, Outlook, or Apple Calendar |
| [Energy Model](docs/features/energy-model.md) | (cross-cutting) | Per-session energy costs and daily budgets |
| [Explore](docs/features/explore.md) | `/explore` | Serendipitous discovery: Surprise Me, Stepping Stones, Topics, Search |
| [What's On Now](docs/features/whats-on-now.md) | `/now` | Sessions in progress and starting next, grouped by category |
| [Ask Compass Assistant](docs/features/ask-compass-assistant.md) | (dialog) | Assistant available by text chat, by voice, or by **photo** (take a picture or upload one, e.g. of a room sign or poster, directly in the chat), with on-device commands and an FAQ |
| [Compass AI Agent](docs/features/compass-ai-agent.md) | `/api/agent` | Tool-using LLM agent that answers questions from the program. An **image option in the chat** lets attendees send a photo of a room sign, which the agent reads to show what happens in that room |
| [Guided Tour](docs/features/guided-tour.md) | (overlay) | Animated, feature-aware walkthrough of the interface |
| [Profile and Identity](docs/features/profile-and-identity.md) | `/card` | Profile, QR interest card, author verification, access needs |
| [Device Sync](docs/features/device-sync.md) | `/sync` | Moves an attendee's own data (plan, interests, settings, profile) between **their own devices**, e.g. from a laptop to a phone, by QR code or link, without an account. It is not shared with other attendees |
| [Accessibility and Settings](docs/features/accessibility-and-settings.md) | `/settings` | Display, reading, motion, pace, and comfort preferences |
| [Announcements and Notifications](docs/features/announcements-and-notifications.md) | (banner, push) | Organizer announcements and Web Push notifications |

### 3.2 Social features (Connect)

These features are disabled by default and enabled individually by organizers.

| Feature | Route | Description |
|---|---|---|
| [Connect Hub](docs/features/connect.md) | `/connect` | Entry point to all social features. Requires a complete profile |
| [Community](docs/features/community.md) | `/community` | Interest map, research matching, and presenter directory |
| [Meeting Requests](docs/features/meeting-requests.md) | `/meet` | Opt-in requests for collaboration, mentoring, internships, or jobs |
| [Meetups and Icebreakers](docs/features/meetups-and-icebreakers.md) | `/meetups` | Small informal gatherings and an organizer-chosen icebreaker question |
| [Live Q&A](docs/features/live-qa.md) | `/qa` | Audience questions with upvoting and a projection view for chairs |
| [Chats](docs/features/chats.md) | `/chat` | Private, group, session, outing, and organizer conversations |
| [Energy Leaderboard](docs/features/energy-leaderboard.md) | `/leaderboard` | Points for attendance and paced participation |
| [City Outings](docs/features/city-outings.md) | `/outings` | Group visits to cultural sites in the host city |
| [Feedback and Problem Reports](docs/features/feedback-and-problem-reports.md) | `/feedback`, `/report` | Daily ratings and in-room issue reports |
| [Talk to an Organizer](docs/features/talk-to-an-organizer.md) | `/help` | Escalation from the assistant to a human organizer |

### 3.3 Organizer features

| Feature | Route | Description |
|---|---|---|
| [Organizer Dashboard](docs/features/organizer-dashboard.md) | `/admin` | Demand forecasts, access planning, moderation, announcements, help chats, and application controls |

## 4. System Architecture

CHI Compass is a Next.js application that serves both the client interface and a set of server routes.

![CHI Compass system architecture: browser, Next.js server, MongoDB, optional InteRecAgent, Ollama server, and optional n8n workflow](docs/architecture.svg)

**Figure 3.** System architecture. Solid arrows are required connections. Dashed arrows are optional ones.

The diagram has three tiers:
- **Browser.** Runs on the attendee's device and works offline.
- **Next.js server.** Serves both the attendee and organizer interfaces and the API routes.
- **Backing services:**
  - MongoDB, which is required
  - a self-hosted Ollama server for the AI models (gpt-oss:20b for chat, qwen2.5vl for photos), reached over HTTPS with an API key
  - an optional InteRecAgent service (Microsoft RecAI), which answers typed questions first and ranks sessions with the application's own tools
  - an optional n8n workflow that mirrors the agent and calls the same Ollama server

Agent questions fall back in order: InteRecAgent, then n8n, then the built-in agent, so attendees always get an answer. Photos of room signs skip InteRecAgent and are read by the vision model, with Tesseract OCR as a fallback.

- **Client state.** The attendee's preferences, interests, plan, and profile live in a versioned Zustand store persisted to `localStorage` (`src/lib/store.ts`).
- **Program data.** The program is a static JSON file (`public/data/programme.json`) indexed in memory by `src/lib/programme-index.ts`. The same index serves the browser and the server.
- **Server storage.** MongoDB holds organizer accounts, shared settings, and opt-in social data (`src/lib/db.ts`, `src/lib/json-store.ts`). Devices are identified only by SHA-256 hashes of random device keys.
- **AI services.** Language and vision models run on an organizer-controlled Ollama server (`src/lib/agent/agent.ts`). Speech is transcribed on the application server by Whisper (`src/lib/stt.ts`). No third-party AI API is called at runtime.
- **Scheduled announcements.** A server task (`src/lib/auto-announce.ts`) posts the day-start, lunch, and coffee-break announcements that the organizers enable.
- **Offline support.** A service worker (`public/sw.js`) caches the application shell and program data with a network-first strategy and delivers push notifications.

## 5. Data Sources and Processing

The program data comes from the competition's public JSON feed (`chidigitalexperience.org/data/<edition>/latest.json`), licensed under CC BY-NC-SA 4.0. A build script converts the roughly 12 MB feed into two compact files:

- `public/data/programme.json` (about 3.7 MB, 1.1 MB compressed): sessions, contributions, rooms, types, and topics
- `public/data/people.json` (about 1.3 MB): authors and keynote speakers

**Topic inference.** The feed provides keywords for fewer than 1% of contributions. The project therefore defines a taxonomy of 28 HCI topics and assigns topics by weighted pattern matching: title ×3, session name ×2, abstract ×1.

**Time correction.** The feed encodes local wall-clock times as if they were UTC. `src/lib/programme-index.ts` converts all times to true instants in the conference time zone. The correction was verified against the official CHI 2026 schedule.

Both files are included in the repository, so the application runs without a data build step.

## 6. Privacy and Data Protection

The competition makes data protection a pass/fail criterion. CHI Compass applies data minimization at every layer:

| Data | Location | Retention |
|---|---|---|
| Preferences, interests, plan, profile, access needs | Device (`localStorage`) | Until the attendee deletes it |
| Device sync snapshot | URL fragment (never transmitted to a server) | Ephemeral |
| Profile QR card | URL fragment | Ephemeral |
| Agent questions, photos, and profile context | Processed in memory. Not stored | Duration of one request |
| Opt-in social data (meetups, Q&A, chats, meeting profiles) | MongoDB, keyed by hashed device key | Chats are deleted 7 days after the conference |
| Shared access needs (opt-in, anonymous) | MongoDB, keyed by a separate hash | One week after the conference |
| Author email confirmation | Keyed fingerprint and domain only | Until released |
| Organizer accounts | MongoDB. Passwords hashed with scrypt | Account lifetime |

Attendees can erase all server-side data linked to their device with **Settings → My data → Delete all my data**, which calls `DELETE /api/me`.

## 7. Accessibility

Accessibility is a primary design goal, not an afterthought:

- **Typeface.** Atkinson Hyperlegible, designed for low-vision readers.
- **Text and color.** Text scaling up to 150%, a high-contrast mode, and dark mode.
- **Motion and spacing.** Reduced motion and WCAG 1.4.12 text spacing.
- **Input and assistive technology.** Full keyboard operation, 44-pixel minimum touch targets, ARIA landmarks, live regions, and native form semantics.
- **Redundant encoding.** Information is never conveyed by color alone.
- **Testing.** Every view is tested automatically with axe-core against WCAG 2.2 AA rules, and the test suites report zero violations.

See [Accessibility and Settings](docs/features/accessibility-and-settings.md).

## 8. Installation and Operation

**Prerequisites:**

- Node.js 20.9 or later (the project is developed with Node.js 24)
- MongoDB 6 or later (local or hosted)
- Optional: an Ollama server for the AI agent
- Optional: an SMTP account for organizer email
- Optional: Docker for the n8n workflow

For a production deployment on Amazon EC2 (Nginx, HTTPS, PM2, MongoDB, and backups), see [DEPLOY-EC2.md](DEPLOY-EC2.md).

```bash
npm ci                         # install dependencies
cp .env.example .env.local     # then fill in the variables listed in Section 9
npm run build                  # production build
npm run start -- -p 3000       # serve on port 3000
```

For development with hot reloading, use `npm run dev`.

## 9. Configuration

Configuration is read from `.env.local`, which must never be committed.

| Variable | Purpose | Required |
|---|---|---|
| `ADMIN_PASSWORD` | Organizer access code required to create an organizer account | Yes |
| `SESSION_SECRET` | Key for signing organizer session cookies | Recommended |
| `CHAIR_EMAIL` | Email of the conference chair, who alone controls application settings. Several addresses may be separated by commas | Recommended |
| `MONGODB_URI`, `MONGODB_DB` | Database connection (default `mongodb://127.0.0.1:27017`, `chi_compass`) | Yes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`/`SMTP_PASSWORD`, `MAIL_FROM` | Outgoing email. Without SMTP, messages are written to the `outbox` collection | Optional |
| `APP_URL` | Public base URL used in emails | Optional |
| `OLLAMA_URL`, `OLLAMA_API_KEY`, `OLLAMA_MODEL`, `OLLAMA_VISION_MODEL` | AI agent model server | Optional |
| `N8N_AGENT_URL` | Webhook of the optional n8n agent workflow | Optional |
| `INTERECAGENT_URL`, `INTERECAGENT_KEY` | The original InteRecAgent (Microsoft RecAI) run as a separate HTTP service. Answers typed questions first, with n8n or the built-in agent as fallback | Optional |
| `STT_MODEL`, `STT_LANGUAGE` | Speech-to-text model (default `onnx-community/whisper-base`) and language (default `english`) | Optional |
| `AUTO_ANNOUNCE_NOW` | Demo clock for automatic announcements (an ISO instant, e.g. `2026-04-13T07:59:50+02:00`) | Optional, demos only |
| `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | Web Push identity (generated automatically if absent) | Optional |
| `ORCID_CLIENT_ID`, `ORCID_CLIENT_SECRET`, `ORCID_REDIRECT_URI` | ORCID sign-in for author verification | Optional |

## 10. Testing and Evaluation

**Static checks:**

```bash
npx tsc --noEmit
npm run build
```

**End-to-end and accessibility tests.** During development, every page and feature was tested end to end with Playwright, and checked for accessibility with axe-core against WCAG 2.2 AA.

**Test sandbox and past editions.** The application was tested with every conference program the competition's data service provides:
- the **sandbox feed** (`/data/sandbox/latest.json`), which deliberately contains edge cases such as missing fields, cancelled sessions, room changes, and reschedules
- every **previous CHI edition** available: CHI 2023 (Hamburg), CHI 2024 (Honolulu), CHI 2025 (Yokohama), and CHI 2026 (Barcelona).

An evaluation script builds each program in a separate folder, leaving the app's data untouched, and runs the application's real logic on it. Each edition gets 14 checks:
- loading and time-zone correction
- energy estimates for every session
- *Build my day* for every day, within budget and without clashes
- *Surprise me*, *Stepping stones*, and research matching
- the agent's tools, including time-of-day filters
- the automatic announcements.

| Program | Sessions | Papers | Days | Time zone | Checks passed |
|---|---|---|---|---|---|
| CHI 2023 | 301 | 1,548 | 7 | Europe/Berlin | 14/14 |
| CHI 2024 | 513 | 1,756 | 6 | Pacific/Honolulu | 14/14 |
| CHI 2025 | 522 | 2,407 | 6 | Asia/Tokyo | 14/14 |
| CHI 2026 | 447 | 2,782 | 5 | Europe/Brussels | 14/14 |
| Sandbox | 536 | 2,421 | 6 | Asia/Tokyo | 14/14 |

In addition, the full interface was run and tested in the browser with the CHI 2026 program and the sandbox feed.

**Screenshots.** All screenshots of the application are in [`docs/screenshots/`](docs/screenshots/): desktop and mobile, light and dark mode, every page and feature. They are captured automatically from a running server, using a demo attendee and blocking every write to the server, and are used in this README and in each feature document.

**Recommender evaluation.** An offline evaluation measures the serendipity of the recommenders. It uses 1,993 real authors who published at both CHI 2025 and CHI 2026: each author's 2025 topics serve as the profile, and topics new in their 2026 papers serve as relevant but unexpected items. The current results:

| Recommender | Serendipity metric | Value | Random baseline |
|---|---|---|---|
| Surprise Me | SER@3 | 33.5% | 22.1% |
| Stepping Stones | SER@12 | 19.3% | (not reported) |

## 11. Project Structure

```
./
├── src/app/              Routes (pages) and API routes (src/app/api/*)
├── src/components/       Application components; ui-bits.tsx holds accessible primitives
├── src/lib/              Domain logic: store, program index, energy, recommenders, agent, social
├── src/lib/agent/        LLM agent loop, tools, persona, OCR, n8n bridge
├── src/proxy.ts          Organizer route protection
├── public/               Static assets, program data, service worker, manifest
├── docs/screenshots/     Screenshots used in this README and the feature documents
├── docs/features/        One document per feature
├── DEPLOY-EC2.md         Production deployment on Amazon EC2
└── .env.example          All settings, without values
```

## 12. Limitations and Future Work

- **Energy costs** are design estimates by session type, not empirical measurements. Validating them with attendees is future work.
- **Crowd levels in the organizer dashboard** are forecast from 3,200 synthetic attendees, because real attendee data is unavailable before the conference.
- **Talk-level detail.** The program feed provides times for sessions only, not for individual talks, and does not identify the presenting author.
- **Recommendation evidence.** The recommendation methods are content- and knowledge-based. A tool-based conversational recommender following InteRecAgent [1] is integrated as an optional service. Its evaluation with attendees is future work.
- **Author verification** confirms control of an ORCID record or an institutional address. It does not confirm legal identity.

## 13. Third-Party Software and Models

**Runtime libraries:**

- Next.js 16, React 19, TypeScript
- Tailwind CSS 4, tw-animate-css, shadcn/ui with Base UI, class-variance-authority
- Zustand, date-fns, Recharts
- qrcode.react, @yudiel/react-qr-scanner, lucide-react, sonner, next-themes
- MongoDB Node.js driver, Nodemailer, web-push
- Tesseract.js with English language data

**Development and testing:** Playwright and @axe-core/playwright.

**AI models:**
- self-hosted through Ollama, optional: Llama 3.1 8B (reasoning and tool calls) and Qwen-VL (reading signs in photos)
- on the application server: Whisper base (`onnx-community/whisper-base`, via @huggingface/transformers and onnxruntime-node) for speech-to-text

**Typefaces:** Atkinson Hyperlegible, plus Fraunces, Nunito, and Outfit for the alternative designs.

**Photographs:** credited individually on the About page.

## 14. License and Attribution

- **Source code:** MIT License (see `LICENSE`).
- **Program data:** © ACM CHI, licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- **Photographs:** CC0, CC BY, or CC BY-SA, as credited on the About page.

## 15. References

[1] Huang, X., Lian, J., Lei, Y., Yao, J., Lian, D., and Xie, X. *Recommender AI Agent: Integrating Large Language Models for Interactive Recommendations.* ACM Transactions on Information Systems, 2025.

[2] Robertson, S., and Zaragoza, H. The Probabilistic Relevance Framework: BM25 and Beyond. *Foundations and Trends in Information Retrieval* 3, 4 (2009), 333–389.

[3] Kotkov, D., Wang, S., and Veijalainen, J. A Survey of Serendipity in Recommender Systems. *Knowledge-Based Systems* 111 (2016), 180–192.

[4] World Wide Web Consortium. *Web Content Accessibility Guidelines (WCAG) 2.2.* W3C Recommendation, 2023.

[5] Miserandino, C. The Spoon Theory. *ButYouDontLookSick.com*, 2003.
