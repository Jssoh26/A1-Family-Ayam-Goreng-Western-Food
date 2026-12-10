import Link from "next/link";
import { PageHeader, Pager, Panel, Table, td } from "@/components/admin/Page";
import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button, input } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { one, outletOptions, pageFromParams, periodFromParams, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { formatSGD } from "@/lib/money";

export const metadata = { title: "Sales" };
const PAGE = 50;

export default async function SalesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("sales.view");
  const sp = await searchParams;
  const { key, from, to, outlet, period } = periodFromParams(sp, "this_month");
  const status = ["completed", "voided"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const q = (one(sp, "q") ?? "").trim().slice(0, 60);
  const page = pageFromParams(sp);
  const sql = db();
  const start = period.start ?? new Date("2000-01-01");
  const where = sql`
    t.occurred_at >= ${start} and t.occurred_at < ${period.end}
    and (${outlet}::uuid is null or t.outlet_id = ${outlet}::uuid)
    and (${status}::text is null or t.status = ${status}::text)
    and (${q} = '' or t.txn_no ilike ${"%" + q + "%"} or t.reference_no ilike ${"%" + q + "%"})`;
  const [rows, [{ total, sum }], outlets] = await Promise.all([
    sql`select t.id, t.txn_no, t.occurred_at, t.total_amount::text as total, t.status, t.source, t.cost_complete, t.reference_no,
               o.name as outlet, p.name as payment, (select count(*) from app.financial_adjustments a where a.transaction_id = t.id)::int as adjustments
          from app.sales_transactions t join app.outlets o on o.id = t.outlet_id left join app.payment_methods p on p.id = t.payment_method_id
         where ${where} order by t.occurred_at desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total, coalesce(sum(t.total_amount) filter (where t.status = 'completed'), 0)::text as sum from app.sales_transactions t where ${where}`,
    outletOptions(),
  ]);
  const params = { period: key, from, to, outlet: outlet ?? undefined, status: status ?? undefined, q: q || undefined };
  const exportQs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Sales" description="Every sale has a unique number. Sales are never edited or deleted: use void, refund or correction, which keep the original record."
        actions={<>
          {s.permissions.has("data.export") && <>
            <a className={button("light", "sm")} href={`/api/admin/export/sales?format=csv&${exportQs}`}>Export CSV</a>
            <a className={button("light", "sm")} href={`/api/admin/export/sales?format=xlsx&${exportQs}`}>Export Excel</a>
          </>}
          {s.permissions.has("sales.create") && <Link className={button("primary", "sm")} href="/admin/sales/new">Record a sale</Link>}
        </>} />
      <PeriodFilter period={key} from={from} to={to} outlet={outlet ?? undefined} outlets={outlets} extra={<>
        <label className="text-xs font-semibold text-muted">Status
          <select name="status" defaultValue={status ?? ""} className={input + " mt-1 py-2"}>
            <option value="">All</option><option value="completed">Completed</option><option value="voided">Voided</option>
          </select></label>
        <label className="text-xs font-semibold text-muted">Search
          <input name="q" defaultValue={q} placeholder="Sale no. or receipt no." className={input + " mt-1 py-2"} /></label>
      </>} />
      <Panel>
        <p className="mb-3 text-sm text-muted">{period.label}: <strong className="text-ink">{formatSGD(sum as string)}</strong> across completed sales shown.</p>
        <Table head={["Sale no.", "Date (SG)", "Outlet", "Payment", "Total", "Status", ""]}
          empty={rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">No sales match these filters.</p> : null}>
          {rows.map((r) => (
            <tr key={r.id as string} className="hover:bg-cream/60">
              <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/sales/${r.id}`}>{r.txn_no as string}</Link>
                {r.reference_no ? <span className="block text-xs text-muted">Ref {r.reference_no as string}</span> : null}</td>
              <td className={td}>{fmtDateTime(r.occurred_at as Date)}</td>
              <td className={td}>{r.outlet as string}</td>
              <td className={td}>{(r.payment as string) ?? "—"}</td>
              <td className={td + " tabular-nums"}>{formatSGD(r.total as string)}</td>
              <td className={td}><StatusBadge status={r.status as string} /></td>
              <td className={td + " space-x-1"}>
                {!r.cost_complete && <Badge tone="yellow">cost missing</Badge>}
                {(r.adjustments as number) > 0 && <Badge tone="blue">{r.adjustments as number} adj.</Badge>}
                {r.source !== "manual" && <Badge>{r.source as string}</Badge>}
              </td>
            </tr>
          ))}
        </Table>
        <Pager page={page} pageSize={PAGE} total={total as number} params={params} />
      </Panel>
    </>
  );
}
