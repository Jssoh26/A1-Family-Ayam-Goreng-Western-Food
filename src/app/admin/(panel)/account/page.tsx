import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Field } from "@/components/ui/Field";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { logoutAllAction } from "../../(auth)/actions";
import { disableOwnMfaAction, signOutOtherSessionsAction } from "./actions";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const s = await requirePage();
  const [sessions, [u]] = await Promise.all([
    db()`select id, created_at, last_seen_at, ip, user_agent from app.user_sessions where user_id = ${s.user.id} and revoked_at is null and expires_at > now() and idle_expires_at > now() order by last_seen_at desc`,
    db()`select password_changed_at, jsonb_array_length(mfa_recovery_hashes) as codes from app.users where id = ${s.user.id}`,
  ]);
  return (
    <>
      <PageHeader title="My account" description={`${s.user.fullName} · ${s.user.email} · ${s.user.roleId}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Password">
          <p className="text-sm text-muted">Last changed {fmtDateTime(u.password_changed_at as Date)}.</p>
          <Link href="/admin/account/password" className={button("outline", "sm", "mt-3")}>Change password</Link>
        </Panel>
        <Panel title="Two-factor authentication">
          {s.user.mfaEnabled ? (
            <>
              <p className="text-sm"><Badge tone="green">On</Badge> · {u.codes as number} recovery code(s) left</p>
              {s.user.roleId !== "admin" && (
                <ActionForm action={disableOwnMfaAction} submitLabel="Turn off 2FA" submitVariant="outline" className="mt-3" confirm="Turn off two-factor authentication?">
                  <Field label="Confirm with your password" name="password" type="password" required autoComplete="current-password" />
                </ActionForm>
              )}
            </>
          ) : (
            <>
              <p className="text-sm"><Badge tone="yellow">Off</Badge> — recommended for everyone with access to sales data.</p>
              <Link href="/admin/account/mfa-setup" className={button("primary", "sm", "mt-3")}>Set up 2FA</Link>
            </>
          )}
        </Panel>
      </div>
      <Panel className="mt-6" title="Where you're signed in"
        actions={<div className="flex gap-2">
          <ActionForm action={signOutOtherSessionsAction} hideSubmit className="space-y-0"><button className={button("light", "sm")}>Sign out other devices</button></ActionForm>
          <form action={logoutAllAction}><button className={button("danger", "sm")}>Sign out everywhere</button></form>
        </div>}>
        <Table head={["Device", "IP", "Signed in", "Last active", ""]}>
          {sessions.map((x) => (
            <tr key={x.id as string}>
              <td className={td + " max-w-xs truncate text-xs"}>{(x.user_agent as string) ?? "Unknown"}</td><td className={td + " text-xs"}>{(x.ip as string) ?? "—"}</td>
              <td className={td}>{fmtDateTime(x.created_at as Date)}</td><td className={td}>{fmtDateTime(x.last_seen_at as Date)}</td>
              <td className={td}>{x.id === s.sessionId && <Badge tone="green">this device</Badge>}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
