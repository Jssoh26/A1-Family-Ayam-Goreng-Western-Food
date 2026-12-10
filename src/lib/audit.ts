import "server-only";
import { db, type Tx } from "./db";
import { requestMeta } from "./request";
import { logError } from "./log";

export interface AuditEvent {
  actorUserId?: string | null;
  actorLabel?: string | null;
  action: string;
  resourceType?: string;
  resourceId?: string | null;
  outcome?: "success" | "failure" | "denied";
  metadata?: Record<string, unknown>;
}

const SECRET_KEYS = /pass(word)?|token|secret|api[_-]?key|authorization|cookie|otp|code_hash|recovery/i;

/** Removes anything that looks like a credential before it is persisted. */
export function sanitizeMetadata(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitizeMetadata(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_KEYS.test(k) ? "[redacted]" : sanitizeMetadata(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 500) return value.slice(0, 500) + "…";
  return value;
}

/** Write an audit entry inside an existing transaction (atomic with the change). */
export async function auditTx(tx: Tx, e: AuditEvent) {
  const meta = await requestMeta().catch(() => ({ ip: null, userAgent: null }));
  await tx`
    insert into app.audit_logs (actor_user_id, actor_label, action, resource_type, resource_id, outcome, ip, user_agent, metadata)
    values (${e.actorUserId ?? null}, ${e.actorLabel ?? null}, ${e.action}, ${e.resourceType ?? null},
            ${e.resourceId ?? null}, ${e.outcome ?? "success"}, ${meta.ip}, ${meta.userAgent},
            ${tx.json(sanitizeMetadata(e.metadata ?? {}) as never)})`;
}

/** Stand-alone audit entry. Never throws (a logging failure must not break the request). */
export async function audit(e: AuditEvent) {
  try {
    await auditTx(db() as unknown as Tx, e);
  } catch (err) {
    logError("audit.write_failed", err, { action: e.action });
  }
}
