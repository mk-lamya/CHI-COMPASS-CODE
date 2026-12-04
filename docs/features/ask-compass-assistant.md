# Ask Compass Assistant

| Attribute | Value |
|---|---|
| Entry point | Floating *Ask Compass* button (all pages). Welcome dialog on first visit |
| Audience | All attendees |
| Availability | Always enabled. AI answers require the [Compass AI Agent](compass-ai-agent.md) to be online |
| Principal files | `src/components/assistant.tsx`, `src/lib/assistant.ts`, `src/components/faq.tsx`, `src/components/room-agent.tsx` |

## 1. Definition

Ask Compass is a conversational assistant available from every page. It offers three modes:

- **Chat.** A text conversation with optional photo attachments and dictation.
- **Voice.** A hands-free mode with a single microphone control and spoken replies.
- **FAQ.** Answers to frequently asked questions about the conference and the application.

The assistant combines two layers:

1. **On-device commands**, handled by deterministic intent parsing. Examples: "set me up", "build my day", "bigger text", "dark mode", "take the tour", "sync my devices".
2. **Open questions and photos**, forwarded to the [Compass AI Agent](compass-ai-agent.md) when it is available.

### Screenshots

![The Ask Compass home view](../screenshots/assistant.png)

**Figure 1.** The Ask Compass home view: start the guide, chat, talk, take the tour, or browse the FAQ.

![The chat view, with suggested requests and controls for camera, photo upload, and dictation.](../screenshots/assistant-chat.png)

**Figure 2.** The chat view, with suggested requests and controls for camera, photo upload, and dictation.

![Ask Compass on a mobile phone.](../screenshots/assistant-mobile.png)

**Figure 3.** Ask Compass on a mobile phone.

## 2. Significance

Graphical interfaces suit some attendees and tasks less well than conversation. For example, onboarding while walking, asking a factual question about the program, or interacting without fine motor control or full vision. The assistant offers an alternative, equivalent path to the main functions. Onboarding through chat or voice produces the same stored preferences as the visual guide, which supports the principle of multiple means of engagement.

The split between on-device and model-based processing serves three purposes:

- application commands work offline and immediately
- they never leave the device
- the assistant remains useful when the AI server is unavailable

## 3. How to Use

1. Select *Ask Compass* (bottom right). On the first visit, a welcome dialog offers to get started using the form, chat, or voice.
2. **Chat.** Type a message and press *Send*. Optionally:
   - attach a photo with the camera or upload control, for example a room sign (see the agent document)
   - dictate with the microphone control
3. **Voice.** Select the large microphone and speak. The assistant answers aloud and listens again automatically.
4. Use the suggested chips (for example, "What's next?" or "Surprise me") for common requests.
5. When an answer includes sessions, add them to [My Plan](my-plan.md) directly from the answer.
6. If the assistant cannot help, use the *Talk to an organizer* button (see [Talk to an Organizer](talk-to-an-organizer.md)).

## 4. Design and Implementation

- **Intent parsing.** `src/lib/assistant.ts` provides pure parsing functions: yes/no, energy level, needs, topics with synonym maps, intents, and FAQ matching.
- **Replies.** Replies are queued behind a short "thinking" indicator whose duration scales with reply length. This makes the pace of conversation easier to follow.
- **Speech recognition.** Voice input is recorded in the browser (`MediaRecorder`) and stops automatically after a 1.5-second pause.
  - The device decodes the recording to 16 kHz mono audio and sends only that to `/api/stt`.
  - There, Whisper (`onnx-community/whisper-base`, run by transformers.js on the application server's CPU) transcribes it, typically in 1–4 seconds.
  - Nothing is stored.
  - It works in every browser that can record audio, including Firefox (`src/lib/stt-client.ts`, `src/lib/stt.ts`).
- **Spoken replies.** Replies are read aloud with the browser's speech synthesis.
- **Dialog.** The assistant is a native `<dialog>` element opened modally, so focus is trapped and Escape closes it.

## 5. Accessibility and Privacy Considerations

- Voice mode has no text field or chat log, which reduces visual load. Replies are also exposed in a live region.
- Application commands are processed entirely on the device.
- **Speech recognition.** It runs on the organizers' own application server with an open model, so recordings are never sent to a browser vendor or a commercial speech service.
- Messages sent to the AI agent are processed for that request only and are not stored (see [Compass AI Agent](compass-ai-agent.md)).
