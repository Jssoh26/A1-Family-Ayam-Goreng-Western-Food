import { notFound } from "next/navigation";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { SecretResultForm } from "@/components/admin/SecretResultForm";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { updateUserAction, userSecurityAction } from "../actions";

export const metadata = { title: "User" };

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePage("users.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [u] = await sql`select u.*, c.full_name as creator from app.users u left join app.users c on c.id = u.created_by where u.id = ${id}`;
  if (!u) notFound();
  const [sessions, attempts] = await Promise.all([
    sql`select created_at, last_seen_at, ip, user_agent, revoked_at, revoke_reason, expires_at from app.user_sessions where user_id = ${id} order by created_at desc limit 15`,
    sql`select created_at, ip, success, reason from app.login_attempts where user_id = ${id} order by created_at desc limit 15`,
  ]);
  const self = id === s.user.id;
  return (
    <>
      <PageHeader title={u.full_name as string} back={{ href: "/admin/users", label: "Users" }} description={`${u.email} · created ${fmtDateTime(u.created_at as Date)}${u.creator ? ` by ${u.creator}` : ""}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Account">
          <ActionForm action={updateUserAction} submitLabel="Save" confirm="Save changes? A role or status change signs the user out everywhere.">
            <input type="hidden" name="id" value={id} />
            <Field label="Full name" name="full_name" required maxLength={120} defaultValue={u.full_name as string} />
            <Select label="Role" name="role" defaultValue={u.role_id as string} disabled={self} options={[{ value: "admin", label: "Admin" }, { value: "staff", label: "Staff" }, { value: "user", label: "User (no admin access)" }]} />
            <Select label="Status" name="status" defaultValue={u.status as string} disabled={self} options={[{ value: "active", label: "Active" }, { value: "disabled", label: "Disabled" }, { value: "pending", label: "Pending (invited)" }]} />
            {self && <><input type="hidden" name="role" value={u.role_id as string} /><input type="hidden" name="status" value="active" /><p className="text-xs text-muted">You can&apos;t change your own role or status.</p></>}
          </ActionForm>
        </Panel>
        <Panel title="Security">
          <p className="mb-3 text-sm">2FA: {u.mfa_enabled ? <Badge tone="green">on</Badge> : <Badge>off</Badge>} · failed attempts: {u.failed_login_count as number}
            {u.locked_until && (u.locked_until as Date) > new Date() ? <> · <Badge tone="red">locked until {fmtDateTime(u.locked_until as Date)}</Badge></> : null}</p>
          {self ? <p className="text-sm text-muted">Manage your own security from My account.</p> : (
            <div className="grid gap-4 sm:grid-cols-2">
              <SecretResultForm action={userSecurityAction} submitLabel="Create reset link" variant="outline"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="reset_link" /></SecretResultForm>
              <SecretResultForm action={userSecurityAction} submitLabel="Sign out everywhere" variant="outline"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="revoke_sessions" /></SecretResultForm>
              <SecretResultForm action={userSecurityAction} submitLabel="Unlock account" variant="outline"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="unlock" /></SecretResultForm>
              <SecretResultForm action={userSecurityAction} submitLabel="Reset 2FA" variant="danger" confirm="Reset this user's two-factor authentication? Use only if they lost their phone and you've confirmed their identity."><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="reset_mfa" /></SecretResultForm>
            </div>
          )}
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Recent sessions">
          <Table head={["Started", "Last seen", "IP", "State"]}>
            {sessions.map((x, i) => (
              <tr key={i}><td className={td}>{fmtDateTime(x.created_at as Date)}</td><td className={td}>{fmtDateTime(x.last_seen_at as Date)}</td><td className={td + " text-xs"}>{(x.ip as string) ?? "—"}</td>
                <td className={td}>{x.revoked_at ? <Badge>{(x.revoke_reason as string) ?? "ended"}</Badge> : (x.expires_at as Date) < new Date() ? <Badge>expired</Badge> : <Badge tone="green">active</Badge>}</td></tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Recent sign-in attempts">
          <Table head={["When", "IP", "Result"]}>
            {attempts.map((a, i) => (
              <tr key={i}><td className={td}>{fmtDateTime(a.created_at as Date)}</td><td className={td + " text-xs"}>{(a.ip as string) ?? "—"}</td>
                <td className={td}>{a.success ? <Badge tone="green">{a.reason as string}</Badge> : <Badge tone="red">{a.reason as string}</Badge>}</td></tr>
            ))}
          </Table>
        </Panel>
      </div>
    </>
  );
}
