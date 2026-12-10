import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { SecretResultForm } from "@/components/admin/SecretResultForm";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { createUserAction } from "./actions";

export const metadata = { title: "Users & roles" };

export default async function UsersPage() {
  await requirePage("users.manage");
  const sql = db();
  const [users, roles, perms] = await Promise.all([
    sql`select u.id, u.email, u.full_name, u.role_id, u.status, u.mfa_enabled, u.last_login_at, u.locked_until,
               (select count(*) from app.user_sessions s where s.user_id = u.id and s.revoked_at is null and s.expires_at > now())::int as sessions
          from app.users u order by u.status, u.role_id, u.full_name`,
    sql`select id, name, description from app.roles order by case id when 'admin' then 0 when 'staff' then 1 else 2 end`,
    sql`select role_id, array_agg(permission_id order by permission_id) as p from app.role_permissions group by role_id`,
  ]);
  const permsBy = Object.fromEntries(perms.map((r) => [r.role_id as string, r.p as string[]]));
  return (
    <>
      <PageHeader title="Users & roles" description="Only administrators can create accounts. There is no public sign-up. Every change here is audit-logged." />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Panel>
          <Table head={["User", "Role", "Status", "2FA", "Last sign-in", "Sessions"]}>
            {users.map((u) => (
              <tr key={u.id as string} className="hover:bg-cream/60">
                <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/users/${u.id}`}>{u.full_name as string}</Link><span className="block text-xs text-muted">{u.email as string}</span></td>
                <td className={td}>{u.role_id as string}</td>
                <td className={td}><StatusBadge status={u.status as string} />{u.locked_until && (u.locked_until as Date) > new Date() ? <Badge tone="red" className="ml-1">locked</Badge> : null}</td>
                <td className={td}>{u.mfa_enabled ? <Badge tone="green">on</Badge> : <Badge tone={u.role_id === "admin" ? "red" : "neutral"}>off</Badge>}</td>
                <td className={td}>{fmtDateTime(u.last_login_at as Date | null)}</td>
                <td className={td}>{u.sessions as number}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Add a user">
          <SecretResultForm action={createUserAction} submitLabel="Create user">
            <Field label="Full name" name="full_name" required maxLength={120} />
            <Field label="Email" name="email" type="email" required maxLength={254} />
            <Select label="Role" name="role" defaultValue="staff" options={[{ value: "staff", label: "Staff" }, { value: "admin", label: "Admin" }, { value: "user", label: "User (no admin access)" }]} />
            <Select label="How they get access" name="method" options={[{ value: "invite", label: "Invitation link (they choose a password)" }, { value: "temp_password", label: "Temporary password (must change at first sign-in)" }]} />
          </SecretResultForm>
        </Panel>
      </div>
      <Panel className="mt-6" title="Roles & permissions (enforced on the server and in the database)">
        <div className="grid gap-4 md:grid-cols-3">
          {roles.map((r) => (
            <div key={r.id as string} className="rounded-xl border border-line p-3">
              <p className="font-semibold">{r.name as string}</p><p className="text-xs text-muted">{r.description as string}</p>
              <ul className="mt-2 flex flex-wrap gap-1">{(permsBy[r.id as string] ?? []).map((p) => <li key={p}><Badge>{p}</Badge></li>)}
                {!(permsBy[r.id as string] ?? []).length && <li className="text-xs text-muted">No admin permissions</li>}</ul>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
