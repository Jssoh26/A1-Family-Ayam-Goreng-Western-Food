"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { getSession, revokeAllSessions } from "@/lib/auth/session";
import { requireAction } from "@/lib/auth/guard";
import { verifyPassword } from "@/lib/auth/password";
import { safeAction, str, UserError } from "@/lib/safe-action";

export const signOutOtherSessionsAction = safeAction("account.signout_others", async () => {
  const s = await getSession();
  if (!s || s.stage !== "full") throw new UserError("Session expired.");
  await revokeAllSessions(s.user.id, "user_signed_out_others", s.sessionId);
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.logout_others" });
  return ok("All your other sessions have been signed out.");
});

/** Staff may turn off their own optional 2FA; admins can't while it's required. Needs the password. */
export const disableOwnMfaAction = safeAction("account.mfa_disable", async (fd) => {
  const s = await requireAction("dashboard.view");
  if (s.user.roleId === "admin") {
    const [r] = await db()`select value from app.site_settings where key = 'security.require_admin_mfa'`;
    if (r?.value !== false) throw new UserError("Two-factor authentication is required for administrators.");
  }
  const [u] = await db()`select password_hash from app.users where id = ${s.user.id}`;
  if (!u || !(await verifyPassword(u.password_hash as string, z.string().max(256).parse(str(fd, "password"))))) throw new UserError("Password incorrect.");
  await db()`update app.users set mfa_enabled = false, mfa_secret_enc = null, mfa_recovery_hashes = '[]'::jsonb, mfa_last_used_step = null where id = ${s.user.id}`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "auth.mfa_disabled", resourceType: "user", resourceId: s.user.id });
  return ok("Two-factor authentication turned off.");
});
