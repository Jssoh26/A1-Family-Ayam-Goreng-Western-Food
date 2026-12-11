"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { issueAuthToken } from "@/lib/auth/tokens";
import { randomToken } from "@/lib/crypto";
import { sendEmail } from "@/lib/email";
import { safeAction, str, UserError } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { userFilters } from "@/lib/lists/users";

const ROLE = z.enum(["admin", "staff", "user"]);

/** Readable temporary password that satisfies the policy (shown once). */
function tempPassword() {
  const t = randomToken(12).replace(/[-_]/g, "x");
  return `${t.slice(0, 6)}-${t.slice(6, 12)}-${t.slice(12)}9!A`;
}

async function assertAdminRemains(tx: Tx, excludingUserId: string) {
  const [{ n }] = await tx`select count(*)::int as n from app.users where role_id = 'admin' and status = 'active' and id <> ${excludingUserId}`;
  if ((n as number) === 0) throw new UserError("There must always be at least one active administrator.");
}

export const createUserAction = safeAction("users.create", async (fd) => {
  const s = await requireAction("users.manage");
  const v = z.object({
    email: z.email().max(254).transform((e) => e.toLowerCase()), fullName: z.string().trim().min(1).max(120), role: ROLE, method: z.enum(["invite", "temp_password"]),
  }).parse({ email: str(fd, "email"), fullName: str(fd, "full_name"), role: str(fd, "role"), method: str(fd, "method") });
  const result = await db().begin(async (tx) => {
    const [exists] = await tx`select 1 from app.users where email = ${v.email}`;
    if (exists) throw new UserError("A user with that email already exists.");
    const pw = v.method === "temp_password" ? tempPassword() : randomToken(32); // invite: unusable random password until accepted
    const [u] = await tx`
      insert into app.users (email, full_name, password_hash, role_id, status, must_change_password, created_by)
      values (${v.email}, ${v.fullName}, ${await hashPassword(pw)}, ${v.role}, ${v.method === "invite" ? "pending" : "active"}, true, ${s.user.id})
      returning id`;
    let link: string | null = null;
    if (v.method === "invite") link = (await issueAuthToken(tx, u.id as string, "invite", s.user.id)).link;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "users.create", resourceType: "user", resourceId: u.id as string, metadata: { email: v.email, role: v.role, method: v.method } });
    return { id: u.id as string, pw: v.method === "temp_password" ? pw : null, link };
  });
  let emailed = false;
  if (result.link) emailed = await sendEmail(v.email, "You've been invited to the A1 Family admin", `Hi ${v.fullName},\n\nAn administrator created a staff account for you. Set your password within 72 hours:\n${result.link}\n`);
  return ok("User created.", {
    secret: result.pw ?? result.link,
    secretLabel: result.pw ? "Temporary password (shown once — give it to the user in person; they must change it at first sign-in)" : `Invitation link (valid 72 hours)${emailed ? " — also emailed" : " — send it to the user securely"}`,
  });
});

export const updateUserAction = safeAction("users.update", async (fd) => {
  const s = await requireAction("users.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const role = ROLE.parse(str(fd, "role"));
  const status = z.enum(["active", "disabled", "pending"]).parse(str(fd, "status"));
  const fullName = z.string().trim().min(1).max(120).parse(str(fd, "full_name"));
  if (id === s.user.id && (role !== s.user.roleId || status !== "active")) throw new UserError("You can't change your own role or disable yourself. Ask another administrator.");
  await db().begin(async (tx) => {
    const [before] = await tx`select role_id, status, full_name from app.users where id = ${id} for update`;
    if (!before) throw new UserError("User not found.");
    if (before.role_id === "admin" && (role !== "admin" || status !== "active")) await assertAdminRemains(tx, id);
    await tx`update app.users set role_id = ${role}, status = ${status}, full_name = ${fullName} where id = ${id}`;
    if (status === "disabled" || role !== before.role_id) {
      await tx`update app.user_sessions set revoked_at = now(), revoke_reason = 'role_or_status_change' where user_id = ${id} and revoked_at is null`;
    }
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "users.update", resourceType: "user", resourceId: id,
      metadata: { role: { from: before.role_id, to: role }, status: { from: before.status, to: status } } });
  });
  return ok("User updated. Any role or status change signs them out everywhere.");
});

export const userSecurityAction = safeAction("users.security", async (fd) => {
  const s = await requireAction("users.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const op = z.enum(["reset_link", "reset_mfa", "revoke_sessions", "unlock"]).parse(str(fd, "op"));
  if (id === s.user.id && op !== "revoke_sessions") throw new UserError("Use “My account” for your own security settings.");
  const out = await db().begin(async (tx) => {
    const [u] = await tx`select email, full_name, status from app.users where id = ${id} for update`;
    if (!u) throw new UserError("User not found.");
    let secret: string | null = null;
    if (op === "reset_link") secret = (await issueAuthToken(tx, id, "password_reset", s.user.id)).link;
    if (op === "reset_mfa") await tx`update app.users set mfa_enabled = false, mfa_secret_enc = null, mfa_recovery_hashes = '[]'::jsonb, mfa_last_used_step = null where id = ${id}`;
    if (op === "reset_mfa" || op === "revoke_sessions") await tx`update app.user_sessions set revoked_at = now(), revoke_reason = ${"admin_" + op} where user_id = ${id} and revoked_at is null`;
    if (op === "unlock") await tx`update app.users set failed_login_count = 0, locked_until = null where id = ${id}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `users.${op}`, resourceType: "user", resourceId: id });
    return { secret, email: u.email as string };
  });
  if (op === "revoke_sessions" && id === s.user.id) redirect("/admin/login");
  const messages = { reset_link: "Password reset link created (valid 30 minutes). Send it to the user securely.", reset_mfa: "Two-factor authentication reset. They'll set it up again at next sign-in (admins must).", revoke_sessions: "All their sessions were signed out.", unlock: "Account unlocked." };
  return ok(messages[op], out.secret ? { secret: out.secret, secretLabel: "Reset link (shown once)" } : undefined);
});

/**
 * Row/bulk actions. Accounts are never deleted (the audit log and financial records refer to them):
 * "remove" disables the account and signs it out everywhere. You can't act on your own account,
 * and at least one active administrator must remain.
 */
export const userBulkAction = safeBulk("users", async (input) => {
  const s = await requireAction("users.manage");
  const op = z.enum(["disable", "enable", "signout"]).parse(input.op);
  const sql = db();
  const all = await resolveIds(input, (sp, limit) => sql`select u.id from app.users u where ${userFilters(sql, sp).where} limit ${limit}`);
  const ids = all.filter((id) => id !== s.user.id);
  if (ids.length === 0) throw new UserError("You can't change your own account here. Ask another administrator.");
  const n = await sql.begin(async (tx) => {
    let rows;
    if (op === "disable") {
      rows = await tx`update app.users set status = 'disabled' where id = any(${ids}::uuid[]) and status <> 'disabled' returning id, email`;
      const [{ admins }] = await tx`select count(*)::int as admins from app.users where role_id = 'admin' and status = 'active'`;
      if ((admins as number) === 0) throw new UserError("There must always be at least one active administrator.");
      await tx`update app.user_sessions set revoked_at = now(), revoke_reason = 'role_or_status_change' where user_id = any(${ids}::uuid[]) and revoked_at is null`;
    } else if (op === "enable") {
      rows = await tx`update app.users set status = 'active', failed_login_count = 0, locked_until = null where id = any(${ids}::uuid[]) and status = 'disabled' returning id, email`;
    } else {
      rows = await tx`update app.user_sessions set revoked_at = now(), revoke_reason = 'admin_signout' where user_id = any(${ids}::uuid[]) and revoked_at is null returning user_id as id`;
    }
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `users.bulk_${op}`, resourceType: "user", metadata: { ids, affected: rows.length } });
    return op === "signout" ? new Set(rows.map((r) => r.id)).size : rows.length;
  });
  const skippedSelf = all.length !== ids.length ? " Your own account was skipped." : "";
  return ok(op === "signout" ? `Signed out ${plural(n, "user")} on every device.${skippedSelf}` : `${plural(n, "user")} ${op === "disable" ? "disabled and signed out" : "re-enabled"}.${skippedSelf}`);
});
