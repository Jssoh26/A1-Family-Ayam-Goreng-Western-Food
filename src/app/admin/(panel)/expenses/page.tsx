import Link from "next/link";
import { BarList } from "@/components/admin/Charts";
import { ExpenseCreateForm } from "@/components/admin/ExpenseCreateForm";
import { PageHeader, Panel } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { PeriodSelect } from "@/components/admin/list/PeriodSelect";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions, paymentOptions, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { categoryOptions, kindLabel, supplierOptions } from "@/lib/expense-options";
import { fmtDate } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { expenseFilters } from "@/lib/lists/expenses";
import { formatSGD, toCents } from "@/lib/money";
import { createExpenseAction, expenseBulkAction } from "./actions";

export const metadata = { title: "Expenses" };

const VOID: BulkOp = {
  op: "void", label: "Void", tone: "danger",
  confirm: {
    title: "Void these expenses?", confirmLabel: "Void",
    description: "Voided expenses are excluded from reports but kept on record with your reason. Expenses are never deleted. To change an amount, void it and enter it again.",
    reason: { label: "Reason (required, kept on each expense)", placeholder: "e.g. duplicate entry", minLength: 5 },
  },
};

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("expenses.view");
  const sp = await searchParams;
  const canVoid = s.permissions.has("expenses.manage");
  const canCreate = s.permissions.has("expenses.create");
  const sql = db();
  const f = expenseFilters(sql, sp);
  const [[{ total }], byCat, outlets, cats] = await Promise.all([
    sql`select count(*)::int as total from app.expenses e where ${f.where}`,
    sql`select c.name, c.kind, sum(e.amount)::text as amount from app.expenses e join app.expense_categories c on c.id = e.category_id
         where ${f.where} and e.status = 'recorded' group by 1, 2 order by sum(e.amount) desc`,
    outletOptions(), categoryOptions(false),
  ]);
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/expenses");
  const [rows, activeCats, sups, pays] = await Promise.all([
    sql`select e.id, e.expense_no, e.occurred_at, e.description, e.amount::text as amount, e.status, e.source, e.receipt_document_id,
               c.name as category, c.kind, o.name as outlet, sp.name as supplier
          from app.expenses e join app.expense_categories c on c.id = e.category_id
          left join app.outlets o on o.id = e.outlet_id left join app.suppliers sp on sp.id = e.supplier_id
         where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`,
    canCreate ? categoryOptions() : [], canCreate ? supplierOptions() : [], canCreate ? paymentOptions() : [],
  ]);
  const exportQs = new URLSearchParams(Object.entries({ period: f.key, from: f.from, to: f.to, outlet: f.outlet ?? undefined, category: f.category ?? undefined, q: f.q || undefined })
    .filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Expenses" description="Ingredients and packaging are direct costs; rent, utilities and wages are operating expenses; equipment is capital and excluded from profit. This keeps costs from being counted twice."
        actions={<>
          {s.permissions.has("expenses.manage") && <><Link className={button("light", "sm")} href="/admin/expenses/categories">Categories</Link><Link className={button("light", "sm")} href="/admin/expenses/suppliers">Suppliers</Link></>}
          {s.permissions.has("data.export") && <a className={button("light", "sm")} href={`/api/admin/export/expenses?format=xlsx&${exportQs}`}>Export Excel</a>}
          {s.permissions.has("data.export") && <a className={button("light", "sm")} href={`/api/admin/export/expenses?format=csv&${exportQs}`}>Export CSV</a>}
        </>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <AdminList
          create={canCreate ? { label: "Add expense", title: "Add an expense", form: (
            <ExpenseCreateForm action={createExpenseAction} categories={activeCats} suppliers={sups} payments={pays}
              outlets={outlets.map((o) => ({ value: o.id, label: o.name }))} canAttach={s.permissions.has("documents.upload")} />
          ) } : undefined}
          toolbar={<>
            <SearchBox placeholder="Description or invoice no." />
            <PeriodSelect />
            <FilterSelect name="outlet" label="Outlet" allLabel="All outlets" options={outlets.map((o) => ({ value: o.id, label: o.name }))} />
            <FilterSelect name="category" label="Category" options={cats} />
            <FilterSelect name="status" label="Status" options={[{ value: "recorded", label: "Recorded" }, { value: "voided", label: "Voided" }]} />
            <ClearFilters keys={["q", "period", "from", "to", "outlet", "category", "status", "sort", "dir"]} />
          </>}
        >
          <DataTable noun="expense" info={info} action={canVoid ? expenseBulkAction : undefined} bulk={canVoid ? [VOID] : []} rowDelete={VOID} deleteDenied="Your role can't void expenses. Ask an administrator."
            editLabel="Open" empty={f.q ? `No expenses match “${f.q}”.` : "No expenses match these filters."}
            columns={[{ label: "No.", sort: "no" }, { label: "Date", sort: "date" }, { label: "Description" }, { label: "Category" }, { label: "Outlet" }, { label: "Amount", sort: "amount" }, { label: "Status" }]}
            rows={rows.map((r) => ({
              id: r.id as string, label: `${r.expense_no} · ${r.description} · ${formatSGD(r.amount as string)}`, editHref: `/admin/expenses/${r.id}`,
              actionable: r.status === "recorded", deleteDisabled: r.status === "voided" ? "Already voided." : undefined, muted: r.status === "voided",
              cells: cells(
                <Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/expenses/${r.id}`}>{r.expense_no as string}</Link>,
                fmtDate(r.occurred_at as Date),
                <>{r.description as string}{r.supplier ? <span className="block text-xs text-muted">{r.supplier as string}</span> : null}</>,
                <>{r.category as string}<span className="block text-xs text-muted">{kindLabel(r.kind as string)}</span></>,
                (r.outlet as string) ?? "All / shared",
                <span className="tabular-nums">{formatSGD(r.amount as string)}</span>,
                <span className="flex flex-wrap gap-1"><StatusBadge status={r.status as string} />{r.receipt_document_id ? <Badge tone="blue">receipt</Badge> : null}</span>,
              ),
            }))} />
        </AdminList>
        <Panel><BarList title={`By category · ${f.period.label}`} rows={byCat.map((c) => ({ label: c.name as string, value: toCents(c.amount as string), note: kindLabel(c.kind as string) }))} /></Panel>
      </div>
    </>
  );
}
