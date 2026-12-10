import "server-only";
import { db } from "../db";
import { audit } from "../audit";
import { decrypt, sha256Hex } from "../crypto";
import { rateLimit } from "../rate-limit";
import { requestMeta } from "../request";
import { dummyVerify, verifyPassword } from "./password";
import { createSession, getMfaRequiredForRole, getSession, rotateSession } from "./session";
import { verifyTotp } from "./totp";

export const LOCKOUT_THRESHOLD = 5;      // failures before the account locks
const EMAIL_WINDOW_FAILS = 10;           // failures per email per 15 min (incl. unknown emails)
const IP_LIMIT = 30;                     // login attempts per IP per 15 min

/** Progressive lockout: 15 min after 5 failures, doubling each further failure, max 24 h. */
export function lockoutMinutes(failedCount: number): number {
  if (failedCount < LOCKOUT_THRESHOLD) return 0;
  return Math.min(15 * 2 ** (failedCount - LOCKOUT_THRESHOLD), 24 * 60);
}

export type LoginResult =
  | { ok: true; next: "mfa" | "enroll" | "password" | "dashboard" }
  | { ok: false; error: string };

const GENERIC = "Incorrect email or password.";
const THROTTLED = "Too many sign-in attempts. Please wait a few minutes and try again.";

async function recordAttempt(email: string, userId: string | null, success: boolean, reason: string) {
  const { ip } = await requestMeta();
  await db()`insert into app.login_attempts (email, user_id, ip, success, reason) values (${email}, ${userId}, ${ip}, ${success}, ${reason})`;
}

export async function passwordLogin(rawEmail: string, password: string): Promise<LoginResult> {
  const email = rawEmail.trim().toLowerCase().slice(0, 254);
  const { ip } = await requestMeta();
  const sql = db();

  if (!(await rateLimit(`login-ip:${ip ?? "unknown"}`, IP_LIMIT, 900))) {
    await recordAttempt(email, null, false, "ip_rate_limited");
    await audit({ actorLabel: email, action: "auth.login", outcome: "denied", metadata: { reason: "ip_rate_limited" } });
    return { ok: false, error: THROTTLED };
  }
  const [{ fails }] = await sql`
    select count(*)::int as fails from app.login_attempts
     where email = ${email} and not success and created_at > now() - interval '15 minutes'`;
  if ((fails as number) >= EMAIL_WINDOW_FAILS) {
    await recordAttempt(email, null, false, "email_rate_limited");
    return { ok: false, error: THROTTLED };
  }

  const [user] = await sql`
    select id, password_hash, status, role_id, mfa_enabled, must_change_password, failed_login_count, locked_until
      from app.users where email = ${email}`;
  if (!user) {
    await dummyVerify(password);
    await recordAttempt(email, null, false, "unknown_email");
    await audit({ actorLabel: email, action: "auth.login", outcome: "failure", metadata: { reason: "unknown_email" } });
    return { ok: false, error: GENERIC };
  }
  const userId = user.id as string;
  if (user.locked_until && (user.locked_until as Date).getTime() > Date.now()) {
    await recordAttempt(email, userId, false, "locked");
    await audit({ actorUserId: userId, actorLabel: email, action: "auth.login", outcome: "denied", metadata: { reason: "locked" } });
    return { ok: false, error: THROTTLED };
  }
  const valid = await verifyPassword(user.password_hash as string, password);
  if (!valid) {
    const count = (user.failed_login_count as number) + 1;
    const mins = lockoutMinutes(count);
    await sql`
      update app.users set failed_login_count = ${count},
             locked_until = case when ${mins}::int > 0 then now() + make_interval(mins => ${mins}::int) else locked_until end
       where id = ${userId}`;
    await recordAttempt(email, userId, false, "bad_password");
    await audit({ actorUserId: userId, actorLabel: email, action: "auth.login", outcome: "failure", metadata: { reason: "bad_password", failed_count: count, locked_minutes: mins } });
    return { ok: false, error: mins > 0 ? THROTTLED : GENERIC };
  }
  if (user.status !== "active") {
    await recordAttempt(email, userId, false, `status_${user.status}`);
    await audit({ actorUserId: userId, actorLabel: email, action: "auth.login", outcome: "denied", metadata: { reason: `status_${user.status}` } });
    return { ok: false, error: GENERIC };
  }
  if (user.role_id === "user") {
    // Customer-level accounts never get admin access.
    await recordAttempt(email, userId, false, "no_admin_access");
    await audit({ actorUserId: userId, actorLabel: email, action: "auth.login", outcome: "denied", metadata: { reason: "role_user" } });
    return { ok: false, error: "This account does not have access to the admin area." };
  }

  await sql`update app.users set failed_login_count = 0, locked_until = null where id = ${userId}`;
  const mfaRequired = await getMfaRequiredForRole(user.role_id as string);
  const mfaEnabled = user.mfa_enabled as boolean;
  await createSession(userId, !mfaEnabled && !mfaRequired);
  if (!mfaEnabled && !mfaRequired) await sql`update app.users set last_login_at = now() where id = ${userId}`;
  await recordAttempt(email, userId, true, mfaEnabled ? "password_ok_mfa_pending" : "password_ok");
  await audit({ actorUserId: userId, actorLabel: email, action: "auth.login", outcome: "success", metadata: { stage: mfaEnabled ? "mfa_pending" : mfaRequired ? "mfa_enroll" : "complete" } });
  if (mfaEnabled) return { ok: true, next: "mfa" };
  if (mfaRequired) return { ok: true, next: "enroll" };
  return { ok: true, next: user.must_change_password ? "password" : "dashboard" };
}

/** Second factor: a TOTP code, or a one-time recovery code. */
export async function verifySecondFactor(input: string): Promise<LoginResult> {
  const s = await getSession();
  if (!s || s.stage !== "mfa_challenge") return { ok: false, error: "Your sign-in session expired. Please start again." };
  if (!(await rateLimit(`mfa:${s.sessionId}`, 5, 300))) {
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.mfa_verify", outcome: "denied", metadata: { reason: "rate_limited" } });
    return { ok: false, error: THROTTLED };
  }
  const sql = db();
  const [u] = await sql`select mfa_secret_enc, mfa_recovery_hashes, mfa_last_used_step from app.users where id = ${s.user.id}`;
  const code = input.replace(/\s+/g, "").toUpperCase();
  let ok = false;
  let method = "totp";
  if (/^\d{6}$/.test(code) && u?.mfa_secret_enc) {
    const step = verifyTotp(decrypt(u.mfa_secret_enc as string), code);
    // Reject a code from a step that was already used (replay protection).
    if (step !== null && (u.mfa_last_used_step === null || step > Number(u.mfa_last_used_step))) {
      ok = true;
      await sql`update app.users set mfa_last_used_step = ${step} where id = ${s.user.id}`;
    }
  } else if (/^[A-Z2-7]{5}-?[A-Z2-7]{5}$/.test(code)) {
    method = "recovery_code";
    const normalized = code.includes("-") ? code : `${code.slice(0, 5)}-${code.slice(5)}`;
    const hashes = (u?.mfa_recovery_hashes as string[]) ?? [];
    const h = sha256Hex(normalized);
    if (hashes.includes(h)) {
      ok = true;
      await sql`update app.users set mfa_recovery_hashes = ${sql.json(hashes.filter((x) => x !== h))} where id = ${s.user.id}`;
    }
  }
  if (!ok) {
    await recordAttempt(s.user.email, s.user.id, false, "bad_mfa_code");
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.mfa_verify", outcome: "failure", metadata: { method } });
    return { ok: false, error: "That code didn't work. Check your authenticator app and try again." };
  }
  await rotateSession(s.sessionId, { mfaVerified: true });
  await sql`update app.users set last_login_at = now() where id = ${s.user.id}`;
  await recordAttempt(s.user.email, s.user.id, true, "mfa_ok");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.mfa_verify", outcome: "success", metadata: { method } });
  return { ok: true, next: s.user.mustChangePassword ? "password" : "dashboard" };
}
