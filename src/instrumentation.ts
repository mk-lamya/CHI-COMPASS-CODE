/** Runs once when the Next.js server starts (Node.js runtime only): automatic announcements, and the speech model loads in the background. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAutoAnnounce } = await import("./lib/auto-announce");
    startAutoAnnounce();
    const { warmStt } = await import("./lib/stt");
    warmStt();
  }
}
