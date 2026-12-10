import "server-only";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getSession, type SessionContext } from "./session";
import { audit } from "../audit";
import { isSameOrigin } from "../request";
import type { Permission } from "./permissions";

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

const stageRedirect: Record<string, string> = {
  mfa_challenge: "/admin/login/mfa",
  mfa_enroll: "/admin/account/mfa-setup",
  password_change: "/admin/account/password?required=1",
};

/**
 * For admin Server Components (pages/layouts). Deny by default:
 * unauthenticated → login; incomplete MFA / forced password change →
 * that step; missing permission → /admin/forbidden.
 */
export async function requirePage(permission?: Permission, opts: { allowStage?: string | string[] } = {}): Promise<SessionContext> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  const allowed = Array.isArray(opts.allowStage) ? opts.allowStage : [opts.allowStage];
  if (s.stage !== "full" && !allowed.includes(s.stage)) redirect(stageRedirect[s.stage]);
  if (permission && !s.permissions.has(permission)) {
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "access.denied", resourceType: "page", resourceId: permission, outcome: "denied" });
    redirect("/admin/forbidden");
  }
  return s;
}

/** For Server Actions. Throws AuthError; callers convert to a form error. */
export async function requireAction(permission: Permission | Permission[]): Promise<SessionContext> {
  const s = await getSession();
  if (!s || s.stage !== "full") throw new AuthError(401, "Your session has expired. Please sign in again.");
  const needed = Array.isArray(permission) ? permission : [permission];
  const missing = needed.find((p) => !s.permissions.has(p));
  if (missing) {
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "access.denied", resourceType: "action", resourceId: missing, outcome: "denied" });
    throw new AuthError(403, "You don't have permission to do that.");
  }
  return s;
}

export const can = (s: SessionContext | null, p: Permission) => Boolean(s?.permissions.has(p));

/**
 * For Route Handlers. Returns the session, or a 401/403 JSON response.
 * Non-GET requests must also pass the same-origin (CSRF) check.
 */
export async function requireApi(req: Request, permission: Permission): Promise<SessionContext | NextResponse> {
  if (req.method !== "GET" && req.method !== "HEAD" && !isSameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const s = await getSession();
  if (!s || s.stage !== "full") return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!s.permissions.has(permission)) {
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "access.denied", resourceType: "api", resourceId: permission, outcome: "denied" });
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return s;
}
