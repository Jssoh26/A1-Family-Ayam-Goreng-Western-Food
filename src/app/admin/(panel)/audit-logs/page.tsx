import { PageHeader } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { one, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { likePattern, listState, PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";

export const metadata = { title: "Audit log" };

/** Read-only by design: entries can't be edited or deleted through the application (the database blocks it too). */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("audit.view");
  const sp = await searchParams;
  const st = listState(sp);
  const area = (one(sp, "action") ?? "").trim().slice(0, 60);
  const actor = (one(sp, "actor") ?? "").trim().slice(0, 120);
  const outcome = ["success", "failure", "denied"].includes(one(sp, "outcome") ?? "") ? one(sp, "outcome")! : null;
  const sql = db();
  const like = likePattern(st.q);
  const where = sql`(${area} = '' or a.action ilike ${area.replace(/[\\%_]/g, (c) => "\\" + c) + "%"}) and (${actor} = '' or a.actor_label ilike ${likePattern(actor)})
                    and (${outcome}::text is null or a.outcome = ${outcome}::text)
                    and (${st.q} = '' or a.action ilike ${like} or a.actor_label ilike ${like} or a.resource_type ilike ${like} or a.resource_id ilike ${like})`;
  const [[{ total }], areas] = await Promise.all([
    sql`select count(*)::int as total from app.audit_logs a where ${where}`,
    sql`select distinct split_part(action, '.', 1) as area from app.audit_logs order by 1`,
  ]);
  const info = pageInfo(total as number, st.page);
  redirectIfPastEnd(info, st.page, sp, "/admin/audit-logs");
  const rows = await sql`select a.* from app.audit_logs a where ${where} order by a.occurred_at desc limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  const params = { action: area || undefined, actor: actor || undefined, outcome: outcome ?? undefined, q: st.q || undefined };
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Audit log" description="A permanent record of sign-ins, changes and approvals. Entries can't be edited or deleted through the application, and the database blocks it too."
        actions={s.permissions.has("data.export") ? <a className={button("light", "sm")} href={`/api/admin/export/audit?format=csv&${qs}`}>Export CSV</a> : null} />
      <AdminList toolbar={<>
        <SearchBox placeholder="Action, person or record" />
        <FilterSelect name="action" label="Area" options={areas.map((a) => ({ value: `${a.area}.`, label: String(a.area) }))} />
        <FilterSelect name="outcome" label="Outcome" options={[{ value: "success", label: "Success" }, { value: "failure", label: "Failure" }, { value: "denied", label: "Denied" }]} />
        <ClearFilters keys={["q", "action", "actor", "outcome"]} />
      </>}>
        <DataTable noun="entry" info={info} empty="No entries match."
          columns={[{ label: "When" }, { label: "Who" }, { label: "Action" }, { label: "Outcome" }, { label: "Record" }, { label: "Details" }, { label: "IP" }]}
          rows={rows.map((r) => ({
            id: String(r.id), label: String(r.action),
            cells: cells(
              <span className="whitespace-nowrap">{fmtDateTime(r.occurred_at as Date)}</span>,
              (r.actor_label as string) ?? "system",
              <span className="font-mono text-xs">{r.action as string}</span>,
              <Badge tone={r.outcome === "success" ? "green" : r.outcome === "denied" ? "orange" : "red"}>{r.outcome as string}</Badge>,
              <span className="text-xs">{r.resource_type ? `${r.resource_type}${r.resource_id ? ` · ${String(r.resource_id).slice(0, 8)}` : ""}` : "—"}</span>,
              <code className="block max-w-xs truncate text-xs text-muted" title={JSON.stringify(r.metadata)}>{JSON.stringify(r.metadata)}</code>,
              <span className="text-xs">{(r.ip as string) ?? "—"}</span>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
