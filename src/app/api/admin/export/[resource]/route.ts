import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { audit } from "@/lib/audit";
import { requireApi } from "@/lib/auth/guard";
import type { Permission } from "@/lib/auth/permissions";
import { isUuid, periodFromParams, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { neutralize, toCsv, type Cell } from "@/lib/export";
import { sgDateString } from "@/lib/periods";

export const runtime = "nodejs";
const MAX_ROWS = 50_000;

type Builder = (sp: SP) => Promise<{ header: string[]; rows: Cell[][]; name: string }>;

const sgTime = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 16).replace("T", " ");

const BUILDERS: Record<string, { perm: Permission; build: Builder }> = {
  sales: {
    perm: "sales.view",
    build: async (sp) => {
      const { outlet, period } = periodFromParams(sp, "this_month");
      const status = sp.status === "completed" || sp.status === "voided" ? (sp.status as string) : null;
      const rows = await db()`
        select t.txn_no, t.occurred_at, o.name as outlet, t.status, t.source, p.name as payment, t.reference_no, i.item_name, i.quantity::text as qty,
               i.unit_price::text as unit_price, i.line_total::text as line_total, i.unit_cost::text as unit_cost, i.cost_source,
               t.subtotal::text as subtotal, t.discount_total::text as discount, t.tax_total::text as tax, t.total_amount::text as total, t.void_reason
          from app.sales_transactions t join app.outlets o on o.id = t.outlet_id left join app.payment_methods p on p.id = t.payment_method_id
          join app.sales_transaction_items i on i.transaction_id = t.id
         where t.occurred_at >= ${period.start ?? new Date("2000-01-01")} and t.occurred_at < ${period.end}
           and (${outlet}::uuid is null or t.outlet_id = ${outlet}::uuid) and (${status}::text is null or t.status = ${status}::text)
         order by t.occurred_at, t.txn_no limit ${MAX_ROWS}`;
      return {
        name: `sales-${sgDateString(period.start ?? new Date("2000-01-01"))}`,
        header: ["Sale no.", "Date/time (SG)", "Outlet", "Status", "Source", "Payment", "Reference", "Item", "Qty", "Unit price", "Line total", "Unit cost", "Cost source", "Sale subtotal", "Sale discount", "Sale GST", "Sale total", "Void reason"],
        rows: rows.map((r) => [r.txn_no, sgTime(r.occurred_at as Date), r.outlet, r.status, r.source, r.payment, r.reference_no, r.item_name, Number(r.qty),
          Number(r.unit_price), Number(r.line_total), r.unit_cost === null ? null : Number(r.unit_cost), r.cost_source, Number(r.subtotal), Number(r.discount), Number(r.tax), Number(r.total), r.void_reason] as Cell[]),
      };
    },
  },
  expenses: {
    perm: "expenses.view",
    build: async (sp) => {
      const { outlet, period } = periodFromParams(sp, "this_month");
      const category = isUuid(sp.category) ? (sp.category as string) : null;
      const rows = await db()`
        select e.expense_no, e.occurred_at, e.description, c.name as category, c.kind, s.name as supplier, o.name as outlet, e.amount::text as amount,
               e.tax_amount::text as tax, p.name as payment, e.reference_no, e.status, e.source, e.void_reason
          from app.expenses e join app.expense_categories c on c.id = e.category_id left join app.suppliers s on s.id = e.supplier_id
          left join app.outlets o on o.id = e.outlet_id left join app.payment_methods p on p.id = e.payment_method_id
         where e.occurred_at >= ${period.start ?? new Date("2000-01-01")} and e.occurred_at < ${period.end}
           and (${outlet}::uuid is null or e.outlet_id = ${outlet}::uuid) and (${category}::uuid is null or e.category_id = ${category}::uuid)
         order by e.occurred_at limit ${MAX_ROWS}`;
      return {
        name: `expenses-${sgDateString(period.start ?? new Date("2000-01-01"))}`,
        header: ["Expense no.", "Date (SG)", "Description", "Category", "Category type", "Supplier", "Outlet", "Amount", "GST", "Paid by", "Reference", "Status", "Source", "Void reason"],
        rows: rows.map((r) => [r.expense_no, sgTime(r.occurred_at as Date).slice(0, 10), r.description, r.category, r.kind, r.supplier, r.outlet, Number(r.amount), Number(r.tax), r.payment, r.reference_no, r.status, r.source, r.void_reason] as Cell[]),
      };
    },
  },
  audit: {
    perm: "audit.view",
    build: async (sp) => {
      const action = typeof sp.action === "string" ? sp.action.slice(0, 60) : "";
      const rows = await db()`select occurred_at, actor_label, action, outcome, resource_type, resource_id, ip, metadata from app.audit_logs
                              where (${action} = '' or action ilike ${action + "%"}) order by occurred_at desc limit ${MAX_ROWS}`;
      return {
        name: "audit-log",
        header: ["When (SG)", "Who", "Action", "Outcome", "Record type", "Record id", "IP", "Details"],
        rows: rows.map((r) => [sgTime(r.occurred_at as Date), r.actor_label, r.action, r.outcome, r.resource_type, r.resource_id, r.ip, JSON.stringify(r.metadata)] as Cell[]),
      };
    },
  },
};

export async function GET(req: Request, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const b = BUILDERS[resource];
  if (!b) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  const s = await requireApi(req, "data.export");
  if (s instanceof NextResponse) return s;
  if (!s.permissions.has(b.perm)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const sp: SP = Object.fromEntries(url.searchParams.entries());
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const { header, rows, name } = await b.build(sp);
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "data.export", resourceType: resource, metadata: { format, rows: rows.length, params: sp } });
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (format === "csv") {
    return new NextResponse(toCsv(header, rows), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = "A1 Family Admin";
  const ws = wb.addWorksheet(resource);
  ws.addRow(header).font = { bold: true };
  for (const r of rows) ws.addRow(r.map(neutralize));
  ws.views = [{ state: "frozen", ySplit: 1 }];
  header.forEach((_, i) => { ws.getColumn(i + 1).width = Math.min(40, Math.max(10, header[i].length + 4)); });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"` },
  });
}
