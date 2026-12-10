import "server-only";
import { db, type Tx } from "../db";
import { randomToken, sha256Hex } from "../crypto";
import { siteUrl } from "../seo";

export type TokenPurpose = "invite" | "password_reset";
const TTL_MINUTES: Record<TokenPurpose, number> = { invite: 72 * 60, password_reset: 30 };

/**
 * Issues a single-use token (only its SHA-256 hash is stored) and returns
 * the full link. Any earlier unused token of the same purpose is invalidated.
 */
export async function issueAuthToken(tx: Tx | ReturnType<typeof db>, userId: string, purpose: TokenPurpose, createdBy: string | null) {
  const token = randomToken(32);
  await tx`update app.auth_tokens set used_at = now() where user_id = ${userId} and purpose = ${purpose} and used_at is null`;
  await tx`
    insert into app.auth_tokens (user_id, purpose, token_hash, expires_at, created_by)
    values (${userId}, ${purpose}, ${sha256Hex(token)}, now() + make_interval(mins => ${TTL_MINUTES[purpose]}), ${createdBy})`;
  const path = purpose === "invite" ? "invite" : "reset";
  return { link: `${siteUrl()}/admin/${path}/${token}`, ttlMinutes: TTL_MINUTES[purpose] };
}

/** Looks up a valid (unused, unexpired) token. Does not consume it. */
export async function findAuthToken(token: string, purpose: TokenPurpose) {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return null;
  const [row] = await db()`
    select t.id, t.user_id, u.email, u.full_name, u.status
      from app.auth_tokens t join app.users u on u.id = t.user_id
     where t.token_hash = ${sha256Hex(token)} and t.purpose = ${purpose}
       and t.used_at is null and t.expires_at > now()`;
  return row ? { id: row.id as string, userId: row.user_id as string, email: row.email as string, fullName: row.full_name as string, status: row.status as string } : null;
}
