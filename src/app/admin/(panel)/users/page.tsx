import Link from "next/link";
import { PageHeader, Panel } from "@/components/admin/Page";
import { SecretResultForm } from "@/components/admin/SecretResultForm";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { userFilters } from "@/lib/lists/users";
import { createUserAction, userBulkAction } from "./actions";

export const metadata = { title: "Users & roles" };

const BULK: BulkOp[] = [
  { op: "signout", label: "Sign out everywhere", confirm: { title: "Sign these users out on every device?", description: "They can sign in again straight away. Your own account is skipped.", confirmLabel: "Sign out" } },
  { op: "enable", label: "Re-enable", confirm: { title: "Re-enable these accounts?", description: "Disabled users can sign in again. Lockouts are cleared.", confirmLabel: "Re-enable" } },
  { op: "disable", label: "Disable", tone: "danger", confirm: { title: "Disable these accounts?", description: "They are signed out everywhere and can't sign in. Accounts are kept (never deleted) because the audit log and records refer to them. Your own account and the last active administrator can't be disabled.", confirmLabel: "Disable" } },
];

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("users.manage");
  const sp = await searchParams;
  const sql = db();
  const f = userFilters(sql, sp);
  const [{ total }] = await sql`select count(*)::int as total from app.users u where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/users");
  const [users, roles, perms] = await Promise.all([
    sql`select u.id, u.email, u.full_name, u.role_id, u.status, u.mfa_enabled, u.last_login_at, u.locked_until,
               (select count(*) from app.user_sessions x where x.user_id = u.id and x.revoked_at is null and x.expires_at > now())::int as sessions
          from app.users u where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`,
    sql`select id, name, description from app.roles order by case id when 'admin' then 0 when 'staff' then 1 else 2 end`,
    sql`select role_id, array_agg(permission_id order by permission_id) as p from app.role_permissions group by role_id`,
  ]);
  const permsBy = Object.fromEntries(perms.map((r) => [r.role_id as string, r.p as string[]]));
  return (
    <>
      <PageHeader title="Users & roles" description="Only administrators can create accounts. There is no public sign-up. Every change here is audit-logged." />
      <AdminList
        create={{ label: "New user", title: "Add a user", keepOpen: true, form: (
          <SecretResultForm action={createUserAction} submitLabel="Create user">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" name="full_name" required maxLength={120} />
              <Field label="Email" name="email" type="email" required maxLength={254} />
              <Select label="Role" name="role" defaultValue="staff" options={[{ value: "staff", label: "Staff" }, { value: "admin", label: "Admin" }, { value: "user", label: "User (no admin access)" }]} />
              <Select label="How they get access" name="method" options={[{ value: "invite", label: "Invitation link (they choose a password)" }, { value: "temp_password", label: "Temporary password (must change at first sign-in)" }]} />
            </div>
          </SecretResultForm>
        ) }}
        toolbar={<>
          <SearchBox placeholder="Name or email" />
          <FilterSelect name="role" label="Role" options={[{ value: "admin", label: "Admin" }, { value: "staff", label: "Staff" }, { value: "user", label: "User" }]} />
          <FilterSelect name="status" label="Status" options={[{ value: "active", label: "Active" }, { value: "pending", label: "Invited (pending)" }, { value: "disabled", label: "Disabled" }]} />
          <ClearFilters keys={["q", "role", "status", "sort", "dir"]} />
        </>}
      >
        <DataTable noun="user" info={info} action={userBulkAction} bulk={BULK} rowDelete={{ ...BULK[2], label: "Disable" }}
          columns={[{ label: "User", sort: "name" }, { label: "Role", sort: "role" }, { label: "Status" }, { label: "2FA" }, { label: "Last sign-in", sort: "last_login" }, { label: "Sessions" }]}
          rows={users.map((u) => ({
            id: u.id as string, label: `${u.full_name} (${u.email})`, editHref: `/admin/users/${u.id}`,
            actionable: u.id !== s.user.id, deletable: u.status !== "disabled",
            deleteDisabled: u.id === s.user.id ? "You can't disable your own account. Ask another administrator." : u.status === "disabled" ? "Already disabled. Open the user to turn the account back on." : undefined, muted: u.status === "disabled",
            cells: cells(
              <><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/users/${u.id}`}>{u.full_name as string}</Link>
                {u.id === s.user.id && <Badge className="ml-1">you</Badge>}<span className="block text-xs text-muted">{u.email as string}</span></>,
              u.role_id as string,
              <><StatusBadge status={u.status as string} />{u.locked_until && (u.locked_until as Date) > new Date() ? <Badge tone="red" className="ml-1">locked</Badge> : null}</>,
              u.mfa_enabled ? <Badge tone="green">on</Badge> : <Badge tone={u.role_id === "admin" ? "red" : "neutral"}>off</Badge>,
              fmtDateTime(u.last_login_at as Date | null),
              String(u.sessions),
            ),
          }))} />
      </AdminList>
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
