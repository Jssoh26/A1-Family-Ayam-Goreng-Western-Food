import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "../db";
import { randomToken, sha256Hex } from "../crypto";
import { isProd } from "../env";
import { requestMeta } from "../request";

export const SESSION_IDLE_MINUTES = 30;
export const SESSION_ABSOLUTE_HOURS = 12;

/** `__Host-` prefix forces Secure, Path=/ and no Domain in production. */
export const sessionCookieName = () => (isProd() ? "__Host-a1_session" : "a1_session");

export type SessionStage = "full" | "mfa_challenge" | "mfa_enroll" | "password_change";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  roleId: string;
  status: string;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
}

export interface SessionContext {
  sessionId: string;
  user: SessionUser;
  permissions: Set<string>;
  stage: SessionStage;
  mfaVerified: boolean;
}

async function setCookie(token: string, expires: Date) {
  (await cookies()).set(sessionCookieName(), token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(sessionCookieName());
}

export async function createSession(userId: string, mfaVerified: boolean): Promise<void> {
  const token = randomToken(32);
  const meta = await requestMeta();
  const now = Date.now();
  const expires = new Date(now + SESSION_ABSOLUTE_HOURS * 3600_000);
  const idle = new Date(now + SESSION_IDLE_MINUTES * 60_000);
  await db()`
    insert into app.user_sessions (user_id, token_hash, mfa_verified, idle_expires_at, expires_at, ip, user_agent)
    values (${userId}, ${sha256Hex(token)}, ${mfaVerified}, ${idle}, ${expires}, ${meta.ip}, ${meta.userAgent})`;
  await setCookie(token, expires);
}

/** Issue a fresh token for the current session (prevents session fixation after MFA). */
export async function rotateSession(sessionId: string, opts: { mfaVerified?: boolean } = {}) {
  const token = randomToken(32);
  const [row] = await db()`
    update app.user_sessions
       set token_hash = ${sha256Hex(token)},
           mfa_verified = coalesce(${opts.mfaVerified ?? null}::boolean, mfa_verified),
           last_seen_at = now(),
           idle_expires_at = now() + make_interval(mins => ${SESSION_IDLE_MINUTES})
     where id = ${sessionId} and revoked_at is null
     returning expires_at`;
  if (row) await setCookie(token, row.expires_at as Date);
}

export async function revokeSession(sessionId: string, reason: string) {
  await db()`update app.user_sessions set revoked_at = now(), revoke_reason = ${reason} where id = ${sessionId} and revoked_at is null`;
}

export async function revokeAllSessions(userId: string, reason: string, exceptSessionId?: string) {
  await db()`
    update app.user_sessions set revoked_at = now(), revoke_reason = ${reason}
     where user_id = ${userId} and revoked_at is null and id is distinct from ${exceptSessionId ?? null}::uuid`;
}

export async function getMfaRequiredForRole(roleId: string): Promise<boolean> {
  if (roleId !== "admin") return false;
  const [row] = await db()`select value from app.site_settings where key = 'security.require_admin_mfa'`;
  return row ? row.value !== false : true;
}

/**
 * Validates the session cookie against the database on every request.
 * Disabled users, revoked, idle-expired or absolutely-expired sessions
 * are rejected. Memoised per request.
 */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const token = (await cookies()).get(sessionCookieName())?.value;
  if (!token || token.length < 20 || token.length > 100) return null;
  const sql = db();
  const [row] = await sql`
    select s.id as session_id, s.mfa_verified, s.last_seen_at, s.idle_expires_at, s.expires_at,
           u.id, u.email, u.full_name, u.role_id, u.status, u.mfa_enabled, u.must_change_password
      from app.user_sessions s join app.users u on u.id = s.user_id
     where s.token_hash = ${sha256Hex(token)} and s.revoked_at is null`;
  if (!row) return null;
  const now = Date.now();
  if (row.status !== "active" || (row.expires_at as Date).getTime() < now || (row.idle_expires_at as Date).getTime() < now) {
    await revokeSession(row.session_id as string, row.status !== "active" ? "user_disabled" : "expired");
    return null;
  }
  // Slide the idle window at most once a minute.
  if (now - (row.last_seen_at as Date).getTime() > 60_000) {
    await sql`
      update app.user_sessions
         set last_seen_at = now(), idle_expires_at = least(expires_at, now() + make_interval(mins => ${SESSION_IDLE_MINUTES}))
       where id = ${row.session_id as string}`;
  }
  const perms = await sql`select permission_id from app.role_permissions where role_id = ${row.role_id as string}`;
  const user: SessionUser = {
    id: row.id as string,
    email: row.email as string,
    fullName: row.full_name as string,
    roleId: row.role_id as string,
    status: row.status as string,
    mfaEnabled: row.mfa_enabled as boolean,
    mustChangePassword: row.must_change_password as boolean,
  };
  let stage: SessionStage = "full";
  if (!row.mfa_verified) {
    if (user.mfaEnabled) stage = "mfa_challenge";
    else if (await getMfaRequiredForRole(user.roleId)) stage = "mfa_enroll";
  }
  if (stage === "full" && user.mustChangePassword) stage = "password_change";
  return {
    sessionId: row.session_id as string,
    user,
    permissions: new Set(perms.map((p) => p.permission_id as string)),
    stage,
    mfaVerified: row.mfa_verified as boolean,
  };
});
