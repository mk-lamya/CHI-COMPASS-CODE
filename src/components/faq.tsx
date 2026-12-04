"use client";

export const FAQS: { q: string; a: string }[] = [
  { q: "What is CHI Compass?", a: "A companion for CHI that plans around your energy and access needs, helps first-timers, and connects you with people who share your interests." },
  { q: "Is my data private?", a: "There is no account and no tracking. Your plan, interests, profile and settings stay in your browser. What you do in Connect (points, questions, meetups, meeting requests, chats, outings) and any problem you report are kept on the CHI Compass server, linked only to a random key on your device. Settings → Delete all my data removes them." },
  { q: "Is the assistant an AI? Where does my voice go?", a: "App commands (bigger text, dark mode, build my day…) run on your device. Questions about the conference are answered by an AI model run by the organizers, not a commercial AI service; without it, the assistant gives simple built-in answers. Voice input and voice-message transcripts use Whisper, an open speech model run on the CHI Compass server itself: your recording goes only to that server, is written down, and is not kept. No browser maker or commercial service hears it." },
  { q: "How do I find out what’s on in a room?", a: "Open Ask Compass and choose Chat with me. Type the room (for example “room 112”), say it with the microphone, or take or upload a photo of the room sign. An AI agent reads the sign, looks the room up in the program and shows its sessions, ranked for you. It runs on models hosted by the organizers, not a commercial AI service. Your photo, question and preferences are used for that answer only and are not stored. It appears only while the organizers’ models are running." },
  { q: "How is the energy cost worked out?", a: "By session type only, the same for everyone: a keynote uses 1; a paper session or a meet-up uses 2; a workshop or a poster and demo session uses 3; breaks use none. You choose how much you have a day: Low 4, Medium 6 or High 8. The numbers are our estimate of how tiring each type is (listening, then concentrating or socializing, then being hands-on or on your feet), not a measurement." },
  { q: "How does “Build my day” choose?", a: "It picks the best match for your interests in each time slot, skips crowded or standing sessions if you asked, stays within your energy budget, and leaves rest gaps." },
  { q: "What is the profile code?", a: "Your profile as a QR code: your name, your interests and how you like to connect. The code itself holds the data, so showing it uploads nothing. Share it only with people you want to meet. Find it in Settings → Profile." },
  { q: "Why do I have to confirm it’s me?", a: "Only if your name is in the CHI program (authors and keynote speakers), so that nobody else can use it. It’s instant: use the ORCID iD published with your paper, or a code sent to a university or work address at your institution with your name in it. A personal address doesn’t show who you are. We keep only a scrambled fingerprint of your address or iD, and show how you confirmed. If neither works for you, check “I’m not in the program”: everything opens, without the link to your papers." },
  { q: "How do I tell the organizers about my access needs?", a: "In Settings → Profile → Access needs, or at the end of Get started. Choose what you need; it stays on your device. If you check “Share anonymously with the organizers”, they see how many people have each need and in which sessions, so they can prepare captions, interpreters, seating and quiet spaces in time. They never see names, and counts of 1 to 4 appear as “fewer than 5”. Uncheck it to remove it. For something arranged for you personally, contact the conference’s accessibility team." },
  { q: "Can I use it on my phone and laptop?", a: "Yes, without an account. Go to Settings, then Sync to another device, and scan the QR code with your other device. Your data travels inside the code and nothing is uploaded. It copies a snapshot, so sync again after big changes." },
  { q: "Why am I seeing CHI 2026 sessions?", a: "This prototype uses last year's program. The CHI 2027 program loads automatically when it is published in April 2027." },
  { q: "Does it work offline?", a: "Yes. Once loaded, pages and the program are cached, so it keeps working on bad conference Wi-Fi. Voice input needs a connection." },
  { q: "How do I make text bigger or change colors?", a: "Go to Settings, or just ask the assistant: “bigger text”, “dark mode”, “high contrast”." },
  { q: "How do I meet people who work on what I work on?", a: "When the organizers open Community, join the interest map with your card: it groups people by interest, closest to your work first. Research match finds papers like yours and their authors, and the directory searches people by name, university, country or region. Joining is optional and you can leave any time." },
  { q: "How does the energy leaderboard work? Won’t it push me to do too much?", a: "Every attendee is on it, shown with the name on their profile (or “Attendee” and a short code); only that name and the points are shown. Each session you check in to earns 5 points on the day it takes place, and a day whose sessions stay within your energy earns a 5-point bonus, so resting never costs you. Questions and icebreakers add 1, a meetup 2 (3 if you host) and an accepted meeting 2. Pick a day, or the whole conference, which is the sum of your days." },
  { q: "Who sees my meeting requests and contact details?", a: "Only the person you write to sees your request. How to reach you (email, phone or where to find you) is shown to them only if they accept, and theirs is shown to you at the same moment. You can stop taking requests at any time. Organizers can remove a profile but never see messages or contact details." },
  { q: "Who can read my chats, and how long are they kept?", a: "A private chat opens only between two people whose meeting request was accepted; only the two of you can read it, and either of you can close it. Meetup chats are for the people in that meetup, and session chats are open to everyone at the session; organizers can hide messages there. People in a chat you write in can open your profile by tapping your picture. You can also send photos and voice messages: photos are made smaller on your device, which removes where and when they were taken. Everything, with the profile shared with it, is deleted 7 days after the conference, and you can delete your own at any time." },
  { q: "Is live Q&A anonymous?", a: "Yes, unless you choose to show the name from your card. Upvotes are anonymous. Each conference day has its own Q&A. The session chair can show the most upvoted questions on screen, and organizers can hide anything inappropriate." },
  { q: "What is in my community profile?", a: "Only what you choose: your name, interests, the line from your card, and optionally your university and country. No email or phone number is ever shared." },
  { q: "How do city outings work?", a: "When City outings is open, offer a visit to a historic place with a day, time and meeting point, or join someone else's group. Your “how to find me” note is shown only to people in your group, and the organizers can remove any outing. Meet in public places." },
  { q: "How do I report a problem in a room?", a: "Use the “Report or feedback” button (or Report a problem on a session card). Pick the room and what's wrong, like too crowded, too cold or no captions. The organizers are told right away and don't see who you are. If notifications are on, you're told when they're working on it and when it's solved." },
  { q: "Can I give feedback about the day?", a: "Yes, when the organizers open Daily feedback: rate the day, say if the pace was right, and add a comment. It's anonymous." },
  { q: "Who sees the organizer dashboard?", a: "In this demo it runs on synthetic attendees only, no real people. In production it would use anonymous, opt-in totals." },
];

export function FaqList() {
  return (
    <ul className="space-y-2">
      {FAQS.map(({ q, a }) => (
        <li key={q}>
          <details className="group rounded-2xl border bg-background open:bg-muted/50">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
              {q}
              <span aria-hidden className="text-xl text-primary transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="px-4 pb-4 text-muted-foreground">{a}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
