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
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";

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
  // Replies in the language of the page the form was sent from.
  const lang = fd.get("lang");
  const c = getMessages(isLocale(lang) ? lang : DEFAULT_LOCALE).contact;
  const r = c.result;
  fd.delete("lang");
  try {
    // Honeypot: real people never fill this hidden field.
    if (String(fd.get("website") ?? "").length > 0) return ok(r.sent);
    // Time-trap: reject submissions faster than 3 s or older than 2 h after the form was rendered.
    try {
      const { t } = JSON.parse(decrypt(String(fd.get("ft") ?? ""))) as { t: number };
      const age = Date.now() - t;
      if (age < 3000 || age > 2 * 3600_000) return fail(r.wait);
    } catch {
      return fail(r.expired);
    }
    const { ip } = await requestMeta();
    const ipHash = ip ? hmacHex(ip) : null;
    if (!(await rateLimit(`enquiry:${ipHash ?? "unknown"}`, 5, 3600, false))) {
      return fail(r.tooMany);
    }
    if (!(await verifyTurnstile(String(fd.get("cf-turnstile-response") ?? "") || null, ip))) {
      return fail(r.human);
    }
    const parsed = EnquirySchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) {
      if (c === getMessages(DEFAULT_LOCALE).contact) return zodFail(parsed.error);
      // Other languages: name the fields to check in that language (the detailed checks are in English).
      const labels: Record<string, string> = { name: c.name, email: c.email, phone: c.phone, topic: c.topic, outletId: c.outlet, message: c.message, consent: c.privacy };
      const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "")))].map((f) => (labels[f] ?? f).replace(/\s*[*(].*$/, ""));
      return fail(r.check, fields);
    }
    const d = parsed.data;
    await db()`
      insert into app.customer_enquiries (name, email, phone, outlet_id, topic, message, consent_at, ip_hash)
      values (${d.name}, ${d.email}, ${d.phone || null}, ${d.outletId || null}, ${d.topic}, ${d.message}, now(), ${ipHash})`;
    const notify = env().ENQUIRY_NOTIFY_EMAIL;
    if (notify) {
      await sendEmail(notify, `New website enquiry (${d.topic})`, `A new enquiry was received. Read it in the admin dashboard: ${env().SITE_URL}/admin/enquiries`);
    }
    return ok(r.sent);
  } catch (err) {
    logError("enquiry.submit_failed", err);
    return fail(r.failed);
  }
}
