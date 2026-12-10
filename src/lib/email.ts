import "server-only";
import { env } from "./env";
import { logError } from "./log";

/**
 * Sends a plain-text email via Resend's HTTP API when RESEND_API_KEY and
 * EMAIL_FROM are configured. Returns false (never throws) when email is not
 * configured or fails, so callers can fall back gracefully.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const e = env();
  if (!e.RESEND_API_KEY || !e.EMAIL_FROM) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: e.EMAIL_FROM, to: [to], subject, text }),
    });
    if (!res.ok) throw new Error(`Resend responded ${res.status}`);
    return true;
  } catch (err) {
    logError("email.send_failed", err, { subject });
    return false;
  }
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
