"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { decrypt, encrypt, sha256Hex } from "@/lib/crypto";
import { sendEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { requestMeta } from "@/lib/request";
import { passwordLogin, verifySecondFactor } from "@/lib/auth/login";
import { checkPasswordStrength } from "@/lib/auth/password-policy";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { clearSessionCookie, getSession, revokeAllSessions, revokeSession, rotateSession } from "@/lib/auth/session";
import { findAuthToken, issueAuthToken } from "@/lib/auth/tokens";
import { generateRecoveryCodes, generateTotpSecret, verifyTotp } from "@/lib/auth/totp";

const NEXT_PATH = { mfa: "/admin/login/mfa", enroll: "/admin/account/mfa-setup", password: "/admin/account/password?required=1", dashboard: "/admin/dashboard" } as const;

export async function loginAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const email = String(fd.get("email") ?? "");
  const password = String(fd.get("password") ?? "");
  if (!email || !password || password.length > 256) return fail("Enter your email and password.");
  const r = await passwordLogin(email, password);
  if (!r.ok) return fail(r.error);
  redirect(NEXT_PATH[r.next]);
}

export async function mfaAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const code = String(fd.get("code") ?? "").slice(0, 20);
  const r = await verifySecondFactor(code);
  if (!r.ok) return fail(r.error);
  redirect(NEXT_PATH[r.next]);
}

export async function logoutAction(): Promise<void> {
  const s = await getSession();
  if (s) {
    await revokeSession(s.sessionId, "logout");
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.logout" });
  }
  await clearSessionCookie();
  redirect("/admin/login");
}

export async function logoutAllAction(): Promise<void> {
  const s = await getSession();
  if (s) {
    await revokeAllSessions(s.user.id, "logout_all");
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.logout_all" });
  }
  await clearSessionCookie();
  redirect("/admin/login?signed_out=all");
}

const FORGOT_MSG = "If that email belongs to an active staff account, a reset link has been sent. It expires in 30 minutes.";

export async function forgotAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const { ip } = await requestMeta();
  if (!(await rateLimit(`forgot-ip:${ip ?? "unknown"}`, 5, 3600)) || !(await rateLimit(`forgot-email:${sha256Hex(email)}`, 3, 3600))) {
    return fail("Too many requests. Please try again later.");
  }
  const [u] = await db()`select id, full_name from app.users where email = ${email} and status = 'active' and role_id <> 'user'`;
  if (u) {
    const { link } = await issueAuthToken(db(), u.id as string, "password_reset", null);
    const sent = await sendEmail(email, "Reset your A1 Family admin password",
      `Hi ${u.full_name},\n\nUse this link within 30 minutes to set a new password:\n${link}\n\nIf you didn't ask for this, ignore this email — your password won't change.`);
    await audit({ actorUserId: u.id as string, actorLabel: email, action: "auth.password_reset_requested", metadata: { email_sent: sent } });
  }
  return ok(FORGOT_MSG); // same response whether or not the account exists
}

async function setPasswordWithToken(token: string, fd: FormData, purpose: "password_reset" | "invite"): Promise<ActionResult> {
  const pw = String(fd.get("password") ?? "");
  if (pw !== String(fd.get("confirm") ?? "")) return fail("The two passwords don't match.");
  const t = await findAuthToken(token, purpose);
  if (!t || t.status === "disabled") return fail("This link is invalid or has expired. Ask an administrator for a new one.");
  const strength = checkPasswordStrength(pw, [t.email, t.fullName]);
  if (!strength.acceptable) return fail("Please choose a stronger password.", strength.problems);
  const hash = await hashPassword(pw);
  let consumed = true;
  await db().begin(async (tx) => {
    const [used] = await tx`update app.auth_tokens set used_at = now() where id = ${t.id} and used_at is null returning id`;
    if (!used) { consumed = false; return; }
    await tx`
      update app.users set password_hash = ${hash}, password_changed_at = now(), must_change_password = false,
             failed_login_count = 0, locked_until = null,
             status = case when status = 'pending' then 'active' else status end,
             email_verified_at = coalesce(email_verified_at, now())
       where id = ${t.userId}`;
    await tx`update app.user_sessions set revoked_at = now(), revoke_reason = 'password_reset' where user_id = ${t.userId} and revoked_at is null`;
    await auditTx(tx, { actorUserId: t.userId, actorLabel: t.email, action: purpose === "invite" ? "auth.invite_accepted" : "auth.password_reset", resourceType: "user", resourceId: t.userId });
  });
  if (!consumed) return fail("This link has already been used.");
  redirect("/admin/login?reset=1");
}

export async function resetPasswordAction(token: string, _p: ActionResult | null, fd: FormData) {
  return setPasswordWithToken(token, fd, "password_reset");
}
export async function acceptInviteAction(token: string, _p: ActionResult | null, fd: FormData) {
  return setPasswordWithToken(token, fd, "invite");
}

export async function changePasswordAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const s = await getSession();
  if (!s || (s.stage !== "full" && s.stage !== "password_change")) return fail("Your session has expired. Please sign in again.");
  if (!(await rateLimit(`pwchange:${s.user.id}`, 5, 900))) return fail("Too many attempts. Please wait a few minutes.");
  const current = String(fd.get("current") ?? "");
  const pw = String(fd.get("password") ?? "");
  if (pw !== String(fd.get("confirm") ?? "")) return fail("The two new passwords don't match.");
  const [u] = await db()`select password_hash from app.users where id = ${s.user.id}`;
  if (!u || !(await verifyPassword(u.password_hash as string, current))) {
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.password_change", outcome: "failure" });
    return fail("Your current password is incorrect.");
  }
  if (current === pw) return fail("Choose a password that's different from your current one.");
  const strength = checkPasswordStrength(pw, [s.user.email, s.user.fullName]);
  if (!strength.acceptable) return fail("Please choose a stronger password.", strength.problems);
  await db()`update app.users set password_hash = ${await hashPassword(pw)}, password_changed_at = now(), must_change_password = false where id = ${s.user.id}`;
  await revokeAllSessions(s.user.id, "password_changed", s.sessionId);
  await rotateSession(s.sessionId);
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.password_change", resourceType: "user", resourceId: s.user.id });
  if (s.stage === "password_change") redirect("/admin/dashboard");
  return ok("Password changed. Your other sessions have been signed out.");
}

/** Step 1 of MFA enrolment: store a new encrypted secret (not yet enabled). */
export async function startMfaEnrollment(): Promise<{ secret: string } | { error: string }> {
  const s = await getSession();
  if (!s || (s.stage !== "full" && s.stage !== "mfa_enroll")) return { error: "Session expired" };
  if (s.user.mfaEnabled) return { error: "Two-factor authentication is already on." };
  const [u] = await db()`select mfa_secret_enc from app.users where id = ${s.user.id}`;
  if (u?.mfa_secret_enc) return { secret: decrypt(u.mfa_secret_enc as string) }; // resume pending enrolment
  const secret = generateTotpSecret();
  await db()`update app.users set mfa_secret_enc = ${encrypt(secret)} where id = ${s.user.id} and not mfa_enabled`;
  return { secret };
}

/** Step 2: confirm a code, turn MFA on and return one-time recovery codes. */
export async function confirmMfaAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const s = await getSession();
  if (!s || (s.stage !== "full" && s.stage !== "mfa_enroll")) return fail("Your session has expired. Please sign in again.");
  if (!(await rateLimit(`mfa-enroll:${s.sessionId}`, 10, 600))) return fail("Too many attempts. Please wait a few minutes.");
  const code = String(fd.get("code") ?? "").replace(/\s+/g, "");
  const [u] = await db()`select mfa_secret_enc, mfa_enabled from app.users where id = ${s.user.id}`;
  if (!u?.mfa_secret_enc || u.mfa_enabled) return fail("Start the setup again.");
  const step = /^\d{6}$/.test(code) ? verifyTotp(decrypt(u.mfa_secret_enc as string), code) : null;
  if (step === null) return fail("That code didn't match. Check the time on your phone is set automatically and try the newest code.");
  const codes = generateRecoveryCodes(8);
  await db()`
    update app.users set mfa_enabled = true, mfa_last_used_step = ${step},
           mfa_recovery_hashes = ${db().json(codes.map((c) => sha256Hex(c)))}
     where id = ${s.user.id}`;
  await rotateSession(s.sessionId, { mfaVerified: true });
  await revokeAllSessions(s.user.id, "mfa_enabled", s.sessionId);
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.mfa_enabled", resourceType: "user", resourceId: s.user.id });
  return ok("Two-factor authentication is on.", { recoveryCodes: codes });
}
