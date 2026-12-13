import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { SaleForm } from "@/components/admin/SaleForm";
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
import { fmtDateTime, toSgLocalInput } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { saleFilters } from "@/lib/lists/sales";
import { menuOptions } from "@/lib/menu-options";
import { formatSGD } from "@/lib/money";
import { createSaleAction, saleBulkAction } from "./actions";

export const metadata = { title: "Sales" };

const VOID: BulkOp = {
  op: "void", label: "Void", tone: "danger",
  confirm: {
    title: "Void these sales?", confirmLabel: "Void",
    description: "Voided sales are excluded from reports but kept on record with your reason. Sales are never deleted. To fix a mistake instead, open the sale and use “Correct”.",
    reason: { label: "Reason (required, kept on each sale)", placeholder: "e.g. entered twice by mistake", minLength: 5 },
  },
};

export default async function SalesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("sales.view");
  const sp = await searchParams;
  const canVoid = s.permissions.has("sales.adjust");
  const canCreate = s.permissions.has("sales.create");
  const sql = db();
  const f = saleFilters(sql, sp);
  const [[{ total, sum }], outlets] = await Promise.all([
    sql`select count(*)::int as total, coalesce(sum(t.total_amount) filter (where t.status = 'completed'), 0)::text as sum from app.sales_transactions t where ${f.where}`,
    outletOptions(),
  ]);
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/sales");
  const [rows, menu, payments] = await Promise.all([
    sql`select t.id, t.txn_no, t.occurred_at, t.total_amount::text as total, t.status, t.source, t.cost_complete, t.reference_no,
               o.name as outlet, p.name as payment, (select count(*) from app.financial_adjustments a where a.transaction_id = t.id)::int as adjustments
          from app.sales_transactions t join app.outlets o on o.id = t.outlet_id left join app.payment_methods p on p.id = t.payment_method_id
         where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`,
    canCreate ? menuOptions() : [], canCreate ? paymentOptions() : [],
  ]);
  const exportQs = new URLSearchParams(Object.entries({ period: f.key, from: f.from, to: f.to, outlet: f.outlet ?? undefined, status: f.status ?? undefined, q: f.q || undefined })
    .filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader title="Sales" description="Every sale has a unique number. Sales are never edited or deleted: use void, refund or correction, which keep the original record."
        actions={s.permissions.has("data.export") ? <>
          <a className={button("light", "sm")} href={`/api/admin/export/sales?format=csv&${exportQs}`}>Export CSV</a>
          <a className={button("light", "sm")} href={`/api/admin/export/sales?format=xlsx&${exportQs}`}>Export Excel</a>
        </> : null} />
      <AdminList
        create={canCreate && outlets.length > 0 ? { label: "Record a sale", title: "Record a sale", form: (
          <SaleForm action={createSaleAction} menu={menu} outlets={outlets} payments={payments} defaults={{ occurredAt: toSgLocalInput(new Date()) }} />
        ) } : undefined}
        toolbar={<>
          <SearchBox placeholder="Sale no., receipt no. or note" />
          <PeriodSelect />
          <FilterSelect name="outlet" label="Outlet" allLabel="All outlets" options={outlets.map((o) => ({ value: o.id, label: o.name }))} />
          <FilterSelect name="status" label="Status" options={[{ value: "completed", label: "Completed" }, { value: "voided", label: "Voided" }]} />
          <ClearFilters keys={["q", "period", "from", "to", "outlet", "status", "sort", "dir"]} />
        </>}
      >
        <p className="mb-3 text-sm text-muted">{f.period.label}: <strong className="text-ink">{formatSGD(sum as string)}</strong> across the completed sales matching these filters.</p>
        <DataTable noun="sale" info={info} action={canVoid ? saleBulkAction : undefined} bulk={canVoid ? [VOID] : []} rowDelete={VOID} deleteDenied="Your role can't void sales. Ask an administrator."
          editLabel="Open" empty={f.q ? `No sales match “${f.q}”.` : "No sales match these filters."}
          columns={[{ label: "Sale no.", sort: "no" }, { label: "Date (SG)", sort: "date" }, { label: "Outlet" }, { label: "Payment" }, { label: "Total", sort: "total" }, { label: "Status" }, { label: "Notes" }]}
          rows={rows.map((r) => ({
            id: r.id as string, label: `${r.txn_no} · ${formatSGD(r.total as string)}`, editHref: `/admin/sales/${r.id}`,
            actionable: r.status === "completed", deleteDisabled: r.status === "voided" ? "Already voided." : undefined, muted: r.status === "voided",
            cells: cells(
              <><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/sales/${r.id}`}>{r.txn_no as string}</Link>
                {r.reference_no ? <span className="block text-xs text-muted">Ref {r.reference_no as string}</span> : null}</>,
              fmtDateTime(r.occurred_at as Date), r.outlet as string, (r.payment as string) ?? "—",
              <span className="tabular-nums">{formatSGD(r.total as string)}</span>,
              <StatusBadge status={r.status as string} />,
              <span className="flex flex-wrap gap-1">
                {!r.cost_complete && <Badge tone="yellow">cost missing</Badge>}
                {(r.adjustments as number) > 0 && <Badge tone="blue">{r.adjustments as number} adj.</Badge>}
                {r.source !== "manual" && <Badge>{r.source as string}</Badge>}
              </span>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
