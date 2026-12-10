import Link from "next/link";
import { BarList } from "@/components/admin/Charts";
import { PageHeader, Pager, Panel, Table, td } from "@/components/admin/Page";
import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button, input } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, one, outletOptions, pageFromParams, periodFromParams, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { categoryOptions, kindLabel } from "@/lib/expense-options";
import { fmtDate } from "@/lib/format";
import { formatSGD, toCents } from "@/lib/money";

export const metadata = { title: "Expenses" };
const PAGE = 50;

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("expenses.view");
  const sp = await searchParams;
  const { key, from, to, outlet, period } = periodFromParams(sp, "this_month");
  const category = isUuid(one(sp, "category")) ? one(sp, "category")! : null;
  const q = (one(sp, "q") ?? "").trim().slice(0, 60);
  const page = pageFromParams(sp);
  const sql = db();
  const start = period.start ?? new Date("2000-01-01");
  const where = sql`
    e.occurred_at >= ${start} and e.occurred_at < ${period.end}
    and (${outlet}::uuid is null or e.outlet_id = ${outlet}::uuid)
    and (${category}::uuid is null or e.category_id = ${category}::uuid)
    and (${q} = '' or e.description ilike ${"%" + q + "%"} or e.expense_no ilike ${"%" + q + "%"} or e.reference_no ilike ${"%" + q + "%"})`;
  const [rows, [{ total }], byCat, outlets, cats] = await Promise.all([
    sql`select e.id, e.expense_no, e.occurred_at, e.description, e.amount::text as amount, e.status, e.source, e.receipt_document_id,
               c.name as category, c.kind, o.name as outlet, sp.name as supplier
          from app.expenses e join app.expense_categories c on c.id = e.category_id
          left join app.outlets o on o.id = e.outlet_id left join app.suppliers sp on sp.id = e.supplier_id
         where ${where} order by e.occurred_at desc, e.created_at desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total from app.expenses e where ${where}`,
    sql`select c.name, c.kind, sum(e.amount)::text as amount from app.expenses e join app.expense_categories c on c.id = e.category_id
         where ${where} and e.status = 'recorded' group by 1, 2 order by sum(e.amount) desc`,
    outletOptions(), categoryOptions(false),
  ]);
  const params = { period: key, from, to, outlet: outlet ?? undefined, category: category ?? undefined, q: q || undefined };
  const exportQs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Expenses" description="Ingredients & packaging are direct costs; rent, utilities and wages are operating expenses; equipment is capital and excluded from profit. This keeps costs from being counted twice."
        actions={<>
          {s.permissions.has("expenses.manage") && <Link className={button("light", "sm")} href="/admin/expenses/categories">Categories &amp; suppliers</Link>}
          {s.permissions.has("data.export") && <a className={button("light", "sm")} href={`/api/admin/export/expenses?format=xlsx&${exportQs}`}>Export Excel</a>}
          {s.permissions.has("data.export") && <a className={button("light", "sm")} href={`/api/admin/export/expenses?format=csv&${exportQs}`}>Export CSV</a>}
          {s.permissions.has("expenses.create") && <Link className={button("primary", "sm")} href="/admin/expenses/new">Add expense</Link>}
        </>} />
      <PeriodFilter period={key} from={from} to={to} outlet={outlet ?? undefined} outlets={outlets} extra={<>
        <label className="text-xs font-semibold text-muted">Category
          <select name="category" defaultValue={category ?? ""} className={input + " mt-1 py-2"}>
            <option value="">All</option>{cats.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select></label>
        <label className="text-xs font-semibold text-muted">Search
          <input name="q" defaultValue={q} className={input + " mt-1 py-2"} /></label>
      </>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Panel>
          <Table head={["No.", "Date", "Description", "Category", "Outlet", "Amount", "Status"]}
            empty={rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">No expenses match these filters.</p> : null}>
            {rows.map((r) => (
              <tr key={r.id as string} className="hover:bg-cream/60">
                <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/expenses/${r.id}`}>{r.expense_no as string}</Link></td>
                <td className={td}>{fmtDate(r.occurred_at as Date)}</td>
                <td className={td}>{r.description as string}{r.supplier ? <span className="block text-xs text-muted">{r.supplier as string}</span> : null}</td>
                <td className={td}>{r.category as string}<span className="block text-xs text-muted">{kindLabel(r.kind as string)}</span></td>
                <td className={td}>{(r.outlet as string) ?? "All / shared"}</td>
                <td className={td + " tabular-nums"}>{formatSGD(r.amount as string)}</td>
                <td className={td + " space-x-1"}><StatusBadge status={r.status as string} />{r.receipt_document_id ? <Badge tone="blue">receipt</Badge> : null}</td>
              </tr>
            ))}
          </Table>
          <Pager page={page} pageSize={PAGE} total={total as number} params={params} />
        </Panel>
        <Panel><BarList title={`By category · ${period.label}`} rows={byCat.map((c) => ({ label: c.name as string, value: toCents(c.amount as string), note: kindLabel(c.kind as string) }))} /></Panel>
      </div>
    </>
  );
}
