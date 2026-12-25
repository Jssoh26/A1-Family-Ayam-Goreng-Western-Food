import { PageHeader, Panel, Stat, Table, td } from "@/components/admin/Page";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import { SESSION_ABSOLUTE_HOURS, SESSION_IDLE_MINUTES } from "@/lib/auth/session";
import { aiConfigured } from "@/lib/ai/extract";
import { db } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { env, isProd } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { getPublicBusinessInfo, getSetting } from "@/lib/settings";

export const metadata = { title: "Security overview" };

function Check({ ok, label, detail }: { ok: boolean | "warn"; label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <Badge tone={ok === true ? "green" : ok === "warn" ? "yellow" : "red"}>{ok === true ? "OK" : ok === "warn" ? "Check" : "Action"}</Badge>
      <span><span className="font-semibold">{label}</span>{detail && <span className="block text-xs text-muted">{detail}</span>}</span>
    </li>
  );
}

export default async function SecurityPage() {
  await requirePage("audit.view");
  const sql = db();
  const [[c], admins, failures, denied, requireMfa, info] = await Promise.all([
    sql`select (select count(*) from app.login_attempts where not success and created_at > now() - interval '24 hours')::int as fails24,
               (select count(*) from app.users where locked_until > now())::int as locked,
               (select count(*) from app.user_sessions where revoked_at is null and expires_at > now() and idle_expires_at > now())::int as sessions,
               (select count(*) from app.audit_logs where outcome = 'denied' and occurred_at > now() - interval '7 days')::int as denied7`,
    sql`select full_name, email, mfa_enabled, last_login_at from app.users where role_id = 'admin' and status = 'active'`,
    sql`select email, ip, reason, created_at from app.login_attempts where not success order by created_at desc limit 15`,
    sql`select actor_label, resource_id, occurred_at from app.audit_logs where outcome = 'denied' order by occurred_at desc limit 10`,
    getSetting<boolean>("security.require_admin_mfa"),
    getPublicBusinessInfo(),
  ]);
  const e = env();
  const adminsWithoutMfa = admins.filter((a) => !a.mfa_enabled);
  return (
    <>
      <PageHeader title="Security overview" description="A summary of security controls and recent activity. No system is completely secure — this page helps spot problems early." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Failed sign-ins (24h)" value={c.fails24 as number} warn={(c.fails24 as number) > 20} />
        <Stat label="Locked accounts" value={c.locked as number} />
        <Stat label="Active sessions" value={c.sessions as number} />
        <Stat label="Access denied (7 days)" value={c.denied7 as number} />
      </div>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Panel title="Controls">
          <ul className="divide-y divide-line/60 text-sm">
            <Check ok={requireMfa !== false} label="Two-factor authentication required for admins" detail={requireMfa === false ? "Turn this back on in Settings" : undefined} />
            <Check ok={adminsWithoutMfa.length === 0 ? true : "warn"} label={`${admins.length - adminsWithoutMfa.length} of ${admins.length} active admins have 2FA`} detail={adminsWithoutMfa.length ? `Not yet enrolled: ${adminsWithoutMfa.map((a) => a.full_name).join(", ")} (they'll be required to at next sign-in)` : undefined} />
            <Check ok label="Passwords hashed with Argon2id; minimum 12 characters" />
            <Check ok label={`Sessions expire after ${SESSION_IDLE_MINUTES} min idle / ${SESSION_ABSOLUTE_HOURS} h maximum`} detail="Server-side sessions; cookies are HttpOnly, SameSite=Lax and Secure in production" />
            <Check ok label="Account lockout after 5 failed attempts; IP and email rate limits" />
            <Check ok label="Role permissions enforced on the server and by database row-level security" />
            <Check ok label="Audit log is append-only (database triggers block edits and deletes)" />
            <Check ok={isProd() ? true : "warn"} label={`Environment: ${isProd() ? "production" : "development"}`} detail={isProd() ? undefined : "Secure cookies and HSTS only apply in production"} />
            <Check ok={e.STORAGE_DRIVER === "supabase" ? true : "warn"} label={`File storage: ${e.STORAGE_DRIVER}`} detail={e.STORAGE_DRIVER === "local" ? "Local disk is for development; use a private Supabase bucket in production" : "Private bucket, accessed only by the server"} />
            <Check ok={aiConfigured() ? true : "warn"} label={`Claude receipt reading: ${aiConfigured() ? "configured (key held on the server only)" : "not configured"}`} />
            <Check ok={emailConfigured() ? true : "warn"} label={`Email delivery: ${emailConfigured() ? "configured" : "not configured"}`} detail={emailConfigured() ? undefined : "Password resets and invites must be passed on by an admin"} />
            <Check ok={Boolean(process.env.CRON_SECRET) || "warn"} label="Scheduled data-retention clean-up" detail={process.env.CRON_SECRET ? "CRON_SECRET is set" : "Set CRON_SECRET and schedule /api/cron/maintenance"} />
            <Check ok={Boolean(info.email) || "warn"} label="Public contact for questions about personal data" detail={info.email ? "Shown in the Privacy Policy" : "Add a public email in Settings. Singapore's PDPA asks every business to publish one; until then the Privacy Policy points to the contact form."} />
            <Check ok={Boolean(e.TURNSTILE_SECRET_KEY) || "warn"} label="Contact form bot protection" detail={e.TURNSTILE_SECRET_KEY ? "Cloudflare Turnstile + honeypot + rate limit" : "Honeypot, timing check and rate limit active; Turnstile not configured"} />
          </ul>
        </Panel>
        <div className="space-y-6">
          <Panel title="Recent failed sign-ins">
            {failures.length === 0 ? <p className="text-sm text-muted">None.</p> : (
              <Table head={["When", "Email", "Reason", "IP"]}>
                {failures.map((f, i) => <tr key={i}><td className={td}>{fmtDateTime(f.created_at as Date)}</td><td className={td}>{f.email as string}</td><td className={td}>{f.reason as string}</td><td className={td + " text-xs"}>{(f.ip as string) ?? "—"}</td></tr>)}
              </Table>
            )}
          </Panel>
          <Panel title="Recent access denials">
            {denied.length === 0 ? <p className="text-sm text-muted">None.</p> : (
              <Table head={["When", "Who", "Tried"]}>
                {denied.map((d, i) => <tr key={i}><td className={td}>{fmtDateTime(d.occurred_at as Date)}</td><td className={td}>{(d.actor_label as string) ?? "—"}</td><td className={td + " font-mono text-xs"}>{(d.resource_id as string) ?? "—"}</td></tr>)}
              </Table>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
