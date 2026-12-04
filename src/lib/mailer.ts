import { db } from "./db";
import nodemailer, { type Transporter } from "nodemailer";
import { appUrl, emailLayout, esc, logoAttachment, type Block } from "./email-template";

/**
 * Sends organiser emails (account confirmation, verification codes).
 * Real email: set SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS, optional SMTP_SECURE=true and MAIL_FROM.
 * Without SMTP the message is saved to .data/outbox/ on the server (and logged), so the flow still works locally.
 */
export type Mail = { to: string; subject: string; text: string; html: string; attachments?: { filename: string; path: string; cid: string }[] };


let transport: Transporter | null = null;
function smtp() {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  transport ??= nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465, // 465 = TLS from the start, 587 = STARTTLS
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER.trim(), pass: (process.env.SMTP_PASS ?? process.env.SMTP_PASSWORD ?? "").trim() } : undefined,
  });
  return transport;
}

export const emailConfigured = () => !!process.env.SMTP_HOST?.trim();

/** Returns "sent" when delivered by SMTP, "outbox" when saved locally because SMTP is not configured. */
export async function sendMail(mail: Mail): Promise<"sent" | "outbox"> {
  const t = smtp();
  if (t) {
    // MAIL_FROM may be a full "Name <address>" or just a display name; the address falls back to SMTP_FROM_EMAIL, then SMTP_USER
    const mailFrom = process.env.MAIL_FROM?.trim() ?? "";
    const address = (process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "").trim();
    const from = mailFrom.includes("@") ? mailFrom : address ? { name: mailFrom || "CHI Compass", address } : undefined;
    try {
      await t.sendMail({ from, ...mail });
    } catch (e) {
      const err = e as { code?: string; response?: string; message?: string };
      console.error(`[mail] SMTP could not send "${mail.subject}": ${err.code ?? ""} ${err.response ?? err.message ?? ""}`.trim());
      throw e;
    }
    return "sent";
  }
  await (await db()).collection("outbox").insertOne({ ...mail, at: new Date().toISOString() });
  console.log(`[mail] SMTP not configured, saved "${mail.subject}" for ${mail.to} to the database outbox`);
  return "outbox";
}

const button = (label: string, pathname: string): Block[] => {
  const href = appUrl(pathname);
  return href ? [{ kind: "button", label, href }] : [];
};

export function confirmationMail(to: string, name: string, code: string): Mail {
  return {
    to,
    subject: `Your CHI Compass account confirmation code: ${code}`,
    text: `Hello ${name},\n\nYour one-time code to confirm your organizer account is ${code}\n\nEnter it on the sign-in page. It expires in 15 minutes.\nIf you did not create this account, ignore this email.\n\nCHI Compass`,
    html: emailLayout({
      preheader: `Your confirmation code is ${code}. It expires in 15 minutes.`,
      eyebrow: "Organizer account",
      title: "Confirm your email",
      blocks: [
        { kind: "text", html: `Hello ${esc(name)}, welcome to the CHI Compass organizing team. Enter this one-time code on the sign-in page to confirm your account:` },
        { kind: "code", code, expires: "Expires in 15 minutes" },
        ...button("Open the sign-in page", "/admin/login"),
        { kind: "note", html: "If you did not create this account, you can ignore this email. Nobody can use the account without this code." },
      ],
      footer: "You received this because someone created an organizer account with this email address.",
    }),
    attachments: [logoAttachment()],
  };
}

export function resetMail(to: string, name: string, code: string): Mail {
  return {
    to,
    subject: `Your CHI Compass password reset code: ${code}`,
    text: `Hello ${name},

Your code to choose a new organizer password is ${code}

Enter it on the sign-in page under "Forgot your password?". It expires in 15 minutes.
If you did not ask to reset your password, ignore this email: your password has not changed.

CHI Compass`,
    html: emailLayout({
      preheader: `Your password reset code is ${code}. It expires in 15 minutes.`,
      eyebrow: "Organizer account",
      title: "Reset your password",
      blocks: [
        { kind: "text", html: `Hello ${esc(name)}, someone asked to reset the password of your CHI Compass organizer account. Enter this code on the sign-in page to choose a new password:` },
        { kind: "code", code, expires: "Expires in 15 minutes" },
        ...button("Open the sign-in page", "/admin/login"),
        { kind: "note", tone: "warn", html: "<strong>Didn’t ask for this?</strong> Ignore this email. Your password stays the same, and nobody can change it without this code." },
      ],
      footer: "You received this because a password reset was requested for this organizer account.",
    }),
    attachments: [logoAttachment()],
  };
}

export function codeMail(to: string, name: string, code: string): Mail {
  return {
    to,
    subject: `Your CHI Compass verification code: ${code}`,
    text: `Hello ${name},\n\nYour verification code is ${code}\n\nEnter it in the organizer dashboard to confirm your change. It expires in 10 minutes.\nIf you did not ask for this code, change your password.\n\nCHI Compass`,
    html: emailLayout({
      preheader: `Your verification code is ${code}. It expires in 10 minutes.`,
      eyebrow: "Organizer dashboard",
      title: "Confirm your change",
      blocks: [
        { kind: "text", html: `Hello ${esc(name)}, you are about to change something for every attendee. Enter this code in the dashboard to confirm it’s you:` },
        { kind: "code", code, expires: "Expires in 10 minutes · after that, changes stay unlocked for 10 minutes" },
        { kind: "note", tone: "warn", html: "<strong>Didn’t ask for this code?</strong> Someone may know your password. Sign in and change it, and tell the organizing team." },
      ],
      footer: "You received this because a change was requested in the CHI Compass organizer dashboard.",
    }),
    attachments: [logoAttachment()],
  };
}

/** Sent to every verified organiser when an attendee reports a problem in a room. */
export function reportMail(to: string, r: { room: string; problem: string; details: string; at: number }): Mail {
  const when = new Date(r.at).toUTCString();
  return {
    to,
    subject: `Room problem: ${r.problem} in ${r.room}`,
    text: `An attendee reported a problem.\n\nRoom: ${r.room}\nProblem: ${r.problem}\nDetails: ${r.details || "(none)"}\nTime: ${when}\n\nOpen the organizer dashboard, Reports tab, to acknowledge or resolve it.\n\nCHI Compass`,
    html: emailLayout({
      preheader: `${r.problem} in ${r.room}. Open the dashboard to acknowledge it.`,
      eyebrow: "Room report",
      title: `${r.problem} in ${r.room}`,
      blocks: [
        { kind: "text", html: "An attendee just reported a problem. Reports are anonymous." },
        { kind: "facts", rows: [["Room", r.room], ["Problem", r.problem], ["Details", r.details || "(none)"], ["Reported", when]] },
        ...button("Open Reports", "/admin"),
        { kind: "note", html: "Mark it <strong>On it</strong> or <strong>Resolved</strong> in the Reports tab so the rest of the team knows. Need to tell attendees? Publish an announcement." },
      ],
      footer: "You received this because you are a verified CHI Compass organizer.",
    }),
    attachments: [logoAttachment()],
  };
}

/** Sent to the team member an attendee was connected to from the assistant ("Talk to an organizer"). */
export function helpMail(to: string, organizer: string, r: { attendee: string; question: string; at: number }): Mail {
  const when = new Date(r.at).toUTCString();
  return {
    to,
    subject: `${r.attendee} needs help: answer in Help chats`,
    text: `Hi ${organizer},

The assistant couldn't help an attendee, so they were connected to you.

Attendee: ${r.attendee}
Question: ${r.question || "(none yet)"}
Asked: ${when}

Open the organizer dashboard, Help chats tab, to answer. They get a notification when you reply.

CHI Compass`,
    html: emailLayout({
      preheader: `${r.attendee}: ${r.question.slice(0, 90) || "asked to talk to an organizer"}`,
      eyebrow: "Help chat",
      title: `${r.attendee} needs help`,
      blocks: [
        { kind: "text", html: `Hi ${esc(organizer)}, the assistant couldn’t help an attendee, so they were connected to you. You were picked because your status is <strong>Available</strong> or <strong>Busy</strong>.` },
        { kind: "facts", rows: [["Attendee", r.attendee], ["Question", r.question || "(none yet)"], ["Asked", when]] },
        ...button("Answer in Help chats", "/admin"),
        { kind: "note", html: "The attendee gets a notification when you reply. Can’t take it now? Set your status to <strong>Away</strong> so new chats go to someone else." },
      ],
      footer: "You received this because you are on the CHI Compass organizing team.",
    }),
    attachments: [logoAttachment()],
  };
}

/** Attendee: the code that confirms the email they chose for their name in the program. */
export function identityMail(to: string, name: string, code: string): Mail {
  return {
    to,
    subject: `Your CHI Compass email code: ${code}`,
    text: `Hello,\n\nSomeone wants to use the name ${name} in CHI Compass with this email address. Your code is ${code}\n\nEnter it in your Profile. It expires in 10 minutes.\nIf this wasn't you, ignore this email: nothing happens without the code.\n\nCHI Compass`,
    html: emailLayout({
      preheader: `Your code is ${code}. It expires in 10 minutes.`,
      eyebrow: "Profile",
      title: "Confirm your email",
      blocks: [
        { kind: "text", html: `Someone wants to use the name <strong>${esc(name)}</strong> in CHI Compass with this email address. If that’s you, enter this code in your Profile:` },
        { kind: "code", code, expires: "Expires in 10 minutes" },
        { kind: "note", html: "If this wasn’t you, ignore this email. Nothing happens without the code." },
      ],
      footer: "You received this because this address was entered in a CHI Compass profile. We don’t keep your address.",
    }),
    attachments: [logoAttachment()],
  };
}
