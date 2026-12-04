import path from "node:path";

/**
 * Compass-themed email layout (navy header with the compass logo, the CHI 2027 colour stripe, a white card).
 * Email-safe: tables, inline styles, no web fonts or remote images. The logo is attached inline (cid:compass-logo).
 * Supports dark mode in clients that honour prefers-color-scheme (Apple Mail, iOS, some Outlook).
 */
export const LOGO_CID = "compass-logo";
export const logoAttachment = () => ({ filename: "chi-compass.png", path: path.join(process.cwd(), "public", "icon-512.png"), cid: LOGO_CID });

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const C = {
  page: "#f3f1ec",
  card: "#ffffff",
  navy: "#294270",
  royal: "#2e4ea2",
  gold: "#f4b32b",
  ink: "#1b2847",
  muted: "#4a5578",
  line: "#dde1ee",
  accent: "#fdefcf",
  accentInk: "#5a3a00",
  soft: "#eef0f8",
};
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

export type Block =
  | { kind: "text"; html: string }
  | { kind: "code"; code: string; expires: string }
  | { kind: "facts"; rows: [string, string][] }
  | { kind: "button"; label: string; href: string }
  | { kind: "note"; html: string; tone?: "info" | "warn" };

/** Turns the blocks into an email. All text passed in `html` fields must already be escaped. */
export function emailLayout({ preheader, eyebrow, title, blocks, footer }: { preheader: string; eyebrow: string; title: string; blocks: Block[]; footer: string }) {
  const body = blocks
    .map((b) => {
      switch (b.kind) {
        case "text":
          return `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.muted}" class="muted">${b.html}</p>`;
        case "code":
          return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td align="center" class="codebox" style="background:${C.accent};border:2px solid ${C.gold};border-radius:16px;padding:22px 12px">
  <div style="font-family:${MONO};font-size:36px;line-height:1.1;font-weight:700;letter-spacing:10px;color:${C.ink};padding-left:10px" class="ink">${esc(b.code)}</div>
  <div style="margin-top:10px;font-size:13px;color:${C.accentInk}" class="accent-ink">&#9201; ${esc(b.expires)}</div>
</td></tr></table>`;
        case "facts":
          return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border:1px solid ${C.line};border-radius:12px;border-collapse:separate" class="facts">${b.rows
            .map(
              ([k, v], i) =>
                `<tr><td style="padding:12px 16px;width:34%;font-size:14px;font-weight:700;color:${C.ink};vertical-align:top;${i ? `border-top:1px solid ${C.line};` : ""}" class="ink">${esc(k)}</td><td style="padding:12px 16px;font-size:15px;color:${C.muted};${i ? `border-top:1px solid ${C.line};` : ""}" class="muted">${esc(v)}</td></tr>`
            )
            .join("")}</table>`;
        case "button":
          return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 22px"><tr><td style="border-radius:999px;background:${C.royal}" class="btn">
  <a href="${esc(b.href)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px">${esc(b.label)} &rarr;</a>
</td></tr></table>`;
        case "note":
          return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 8px"><tr><td style="background:${b.tone === "warn" ? "#fde8de" : C.soft};border-left:4px solid ${b.tone === "warn" ? "#b04a0c" : C.royal};border-radius:10px;padding:12px 16px;font-size:14px;line-height:1.55;color:${C.muted}" class="note">${b.html}</td></tr></table>`;
      }
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<style>
  @media (max-width: 620px) { .wrap { width: 100% !important; } .pad { padding-left: 22px !important; padding-right: 22px !important; } }
  @media (prefers-color-scheme: dark) {
    .page { background: #111a30 !important; }
    .card { background: #1f2d4f !important; }
    .ink, h1 { color: #f7f1e3 !important; }
    .muted, .note { color: #c9cde3 !important; }
    .codebox { background: #4a3a1a !important; }
    .accent-ink { color: #fde7b0 !important; }
    .note { background: #2a3b63 !important; }
    .facts td { border-color: #34456b !important; }
    .foot { color: #aab1cf !important; }
    .eyebrow { color: #85b8ff !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page}" class="page">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}" class="page">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="wrap" style="width:600px;max-width:600px;font-family:${FONT}">
    <!-- Header -->
    <tr><td style="background:${C.navy};border-radius:20px 20px 0 0;padding:22px 32px" class="pad">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:middle"><img src="cid:${LOGO_CID}" width="44" height="44" alt="" style="display:block;border:0;border-radius:11px"></td>
        <td style="vertical-align:middle;padding-left:14px">
          <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.2px">CHI Compass</div>
          <div style="font-size:13px;color:${C.gold};font-weight:700">Your CHI, your pace</div>
        </td>
      </tr></table>
    </td></tr>
    <!-- CHI 2027 color stripe -->
    <tr><td style="font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td height="6" style="background:${C.gold}"></td><td height="6" style="background:#ef7424"></td><td height="6" style="background:#e17cab"></td><td height="6" style="background:#2a71ac"></td><td height="6" style="background:${C.royal}"></td>
    </tr></table></td></tr>
    <!-- Card -->
    <tr><td style="background:${C.card};border-radius:0 0 20px 20px;padding:30px 32px 26px" class="card pad">
      <div style="font-size:12px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:${C.royal};margin-bottom:8px" class="eyebrow">${esc(eyebrow)}</div>
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;font-weight:800;color:${C.ink}">${esc(title)}</h1>
      ${body}
    </td></tr>
    <!-- Footer -->
    <tr><td style="padding:20px 32px 8px;font-size:12px;line-height:1.6;color:#6b7290;text-align:center" class="foot pad">
      ${footer}<br>
      CHI Compass &middot; companion app concept for the CHI 2027 Digital Experience Competition
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

/** A link into the app for email buttons, from APP_URL (e.g. https://compass.example.org). No button without it. */
export const appUrl = (pathname: string) => {
  const base = process.env.APP_URL?.trim().replace(/\/+$/, "");
  return base ? `${base}${pathname}` : null;
};
