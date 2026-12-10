import { PageHeader, Pager, Panel, Table, td } from "@/components/admin/Page";
import { Badge } from "@/components/ui/Badge";
import { button, input } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { one, pageFromParams, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Audit log" };
const PAGE = 100;

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("audit.view");
  const sp = await searchParams;
  const action = (one(sp, "action") ?? "").trim().slice(0, 60);
  const actor = (one(sp, "actor") ?? "").trim().slice(0, 120);
  const outcome = ["success", "failure", "denied"].includes(one(sp, "outcome") ?? "") ? one(sp, "outcome")! : null;
  const page = pageFromParams(sp);
  const sql = db();
  const where = sql`(${action} = '' or a.action ilike ${action + "%"}) and (${actor} = '' or a.actor_label ilike ${"%" + actor + "%"})
                    and (${outcome}::text is null or a.outcome = ${outcome}::text)`;
  const [rows, [{ total }]] = await Promise.all([
    sql`select a.* from app.audit_logs a where ${where} order by a.occurred_at desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total from app.audit_logs a where ${where}`,
  ]);
  const params = { action: action || undefined, actor: actor || undefined, outcome: outcome ?? undefined };
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Audit log" description="A permanent record of sign-ins, changes and approvals. Entries cannot be edited or deleted through the application — the database blocks it."
        actions={s.permissions.has("data.export") ? <a className={button("light", "sm")} href={`/api/admin/export/audit?format=csv&${qs}`}>Export CSV</a> : null} />
      <Panel>
        <form method="get" className="mb-3 flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-muted">Action starts with<input name="action" defaultValue={action} placeholder="e.g. sales. or auth." className={input + " mt-1 py-2"} /></label>
          <label className="text-xs font-semibold text-muted">Who<input name="actor" defaultValue={actor} className={input + " mt-1 py-2"} /></label>
          <label className="text-xs font-semibold text-muted">Outcome
            <select name="outcome" defaultValue={outcome ?? ""} className={input + " mt-1 py-2"}><option value="">All</option><option value="success">Success</option><option value="failure">Failure</option><option value="denied">Denied</option></select></label>
          <button className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Filter</button>
        </form>
        <Table head={["When", "Who", "Action", "Outcome", "Record", "Details", "IP"]}>
          {rows.map((r) => (
            <tr key={String(r.id)}>
              <td className={td + " whitespace-nowrap"}>{fmtDateTime(r.occurred_at as Date)}</td>
              <td className={td}>{(r.actor_label as string) ?? "system"}</td>
              <td className={td + " font-mono text-xs"}>{r.action as string}</td>
              <td className={td}><Badge tone={r.outcome === "success" ? "green" : r.outcome === "denied" ? "orange" : "red"}>{r.outcome as string}</Badge></td>
              <td className={td + " text-xs"}>{r.resource_type ? `${r.resource_type}${r.resource_id ? ` · ${String(r.resource_id).slice(0, 8)}` : ""}` : "—"}</td>
              <td className={td + " max-w-xs"}><code className="block truncate text-xs text-muted" title={JSON.stringify(r.metadata)}>{JSON.stringify(r.metadata)}</code></td>
              <td className={td + " text-xs"}>{(r.ip as string) ?? "—"}</td>
            </tr>
          ))}
        </Table>
        <Pager page={page} pageSize={PAGE} total={total as number} params={params} />
      </Panel>
    </>
  );
}
