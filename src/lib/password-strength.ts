/**
 * Strong-password rules for organiser accounts. The same check runs in the browser (live checklist) and on the
 * server (the real gate), so the rules can't drift apart.
 */
export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;

// A few of the most common passwords and conference words; anything containing these is too guessable
const COMMON = ["password", "passw0rd", "123456", "qwerty", "azerty", "letmein", "welcome", "admin", "iloveyou", "abc123", "chi2027", "chi2026", "compass", "organiser", "organizer", "conference"];

export type Rule = { id: string; label: string; met: boolean };

export function passwordRules(pw: string, ctx: { email?: string; name?: string } = {}): Rule[] {
  const lower = pw.toLowerCase();
  const personal = [ctx.email?.split("@")[0], ...(ctx.name?.split(/\s+/) ?? [])].filter((x): x is string => !!x && x.length >= 3).map((x) => x.toLowerCase());
  return [
    { id: "length", label: `At least ${MIN_PASSWORD} characters`, met: pw.length >= MIN_PASSWORD && pw.length <= MAX_PASSWORD },
    { id: "upper", label: "An uppercase letter (A–Z)", met: /\p{Lu}/u.test(pw) },
    { id: "lower", label: "A lowercase letter (a–z)", met: /\p{Ll}/u.test(pw) },
    { id: "number", label: "A number (0–9)", met: /\d/.test(pw) },
    { id: "symbol", label: "A symbol, like ! ? # or a space", met: /[^\p{L}\p{N}]/u.test(pw) },
    {
      id: "guess",
      label: "Not your name, email or a common password",
      met: pw.length > 0 && !COMMON.some((c) => lower.includes(c)) && !personal.some((x) => lower.includes(x)) && !/(.)\1{3,}/.test(pw),
    },
  ];
}

export const isStrong = (pw: string, ctx?: { email?: string; name?: string }) => passwordRules(pw, ctx).every((r) => r.met);

/** The first unmet rule, phrased as an instruction for an error message. */
export function weakReason(pw: string, ctx?: { email?: string; name?: string }) {
  const miss = passwordRules(pw, ctx).filter((r) => !r.met);
  return miss.length ? `Choose a stronger password. It still needs: ${miss.map((r) => r.label[0].toLowerCase() + r.label.slice(1)).join("; ")}.` : "";
}
