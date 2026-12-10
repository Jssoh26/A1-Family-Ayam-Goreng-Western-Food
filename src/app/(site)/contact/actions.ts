"use server";
import { fail, ok, zodFail, type ActionResult } from "@/lib/action-result";
import { decrypt, hmacHex } from "@/lib/crypto";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { logError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { requestMeta } from "@/lib/request";
import { EnquirySchema } from "@/lib/validation/enquiry";

async function verifyTurnstile(token: string | null, ip: string | null): Promise<boolean> {
  const secret = env().TURNSTILE_SECRET_KEY;
  if (!secret) return true; // not configured: honeypot + time-trap + rate limit still apply
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) });
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  return Boolean(data.success);
}

export async function submitEnquiry(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    // Honeypot: real people never fill this hidden field.
    if (String(fd.get("website") ?? "").length > 0) return ok("Thanks! Your message has been sent.");
    // Time-trap: reject submissions faster than 3 s or older than 2 h after the form was rendered.
    try {
      const { t } = JSON.parse(decrypt(String(fd.get("ft") ?? ""))) as { t: number };
      const age = Date.now() - t;
      if (age < 3000 || age > 2 * 3600_000) return fail("Please wait a moment and try sending again.");
    } catch {
      return fail("Your form expired. Please refresh the page and try again.");
    }
    const { ip } = await requestMeta();
    const ipHash = ip ? hmacHex(ip) : null;
    if (!(await rateLimit(`enquiry:${ipHash ?? "unknown"}`, 5, 3600, false))) {
      return fail("You've sent several messages recently. Please try again later.");
    }
    if (!(await verifyTurnstile(String(fd.get("cf-turnstile-response") ?? "") || null, ip))) {
      return fail("We couldn't verify you're human. Please try again.");
    }
    const parsed = EnquirySchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) return zodFail(parsed.error);
    const d = parsed.data;
    await db()`
      insert into app.customer_enquiries (name, email, phone, outlet_id, topic, message, consent_at, ip_hash)
      values (${d.name}, ${d.email}, ${d.phone || null}, ${d.outletId || null}, ${d.topic}, ${d.message}, now(), ${ipHash})`;
    const notify = env().ENQUIRY_NOTIFY_EMAIL;
    if (notify) {
      await sendEmail(notify, `New website enquiry (${d.topic})`, `A new enquiry was received. Read it in the admin dashboard: ${env().SITE_URL}/admin/enquiries`);
    }
    return ok("Thank you! We've received your message and will get back to you as soon as we can.");
  } catch (err) {
    logError("enquiry.submit_failed", err);
    return fail("Sorry, your message couldn't be sent right now. Please try again later.");
  }
}
