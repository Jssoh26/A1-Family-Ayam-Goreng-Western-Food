import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Field, Select } from "@/components/ui/Field";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, paymentOptions, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { formatSGD } from "@/lib/money";
import { adjustSaleAction, voidSaleAction } from "../actions";

export const metadata = { title: "Sale details" };

export default async function SaleDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const s = await requirePage("sales.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [t] = await sql`
    select t.*, o.name as outlet, p.name as payment, cu.full_name as created_by_name, vu.full_name as voided_by_name,
           orig.txn_no as corrected_from_no, (select id from app.sales_transactions c where c.corrected_from_id = t.id limit 1) as correction_id,
           d.doc_no
      from app.sales_transactions t join app.outlets o on o.id = t.outlet_id
      left join app.payment_methods p on p.id = t.payment_method_id
      left join app.users cu on cu.id = t.created_by left join app.users vu on vu.id = t.voided_by
      left join app.sales_transactions orig on orig.id = t.corrected_from_id
      left join app.documents d on d.id = t.source_document_id
     where t.id = ${id}`;
  if (!t) notFound();
  const [items, adjs, payments] = await Promise.all([
    sql`select * from app.sales_transaction_items where transaction_id = ${id} order by created_at`,
    sql`select a.*, u.full_name from app.financial_adjustments a left join app.users u on u.id = a.created_by where a.transaction_id = ${id} order by a.created_at`,
    paymentOptions(),
  ]);
  const canAdjust = s.permissions.has("sales.adjust") && t.status === "completed";
  const finance = s.permissions.has("finance.view");
  const saved = (await searchParams).saved;
  return (
    <>
      <PageHeader title={`Sale ${t.txn_no}`} back={{ href: "/admin/sales", label: "Sales" }}
        actions={canAdjust ? <Link className={button("outline", "sm")} href={`/admin/sales/new?correct=${id}`}>Correct this sale</Link> : null} />
      {saved && <p role="status" className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">Sale recorded.</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Items">
          <Table head={["Item", "Qty", "Unit price", "Line total", ...(finance ? ["Unit cost", "Cost source"] : [])]}>
            {items.map((i) => (
              <tr key={i.id as string}>
                <td className={td}>{i.item_name as string}</td>
                <td className={td}>{Number(i.quantity)}</td>
                <td className={td}>{formatSGD(i.unit_price as string)}</td>
                <td className={td}>{formatSGD(i.line_total as string)}</td>
                {finance && <td className={td}>{i.unit_cost === null ? <Badge tone="yellow">unknown</Badge> : formatSGD(i.unit_cost as string)}</td>}
                {finance && <td className={td + " text-xs text-muted"}>{(i.cost_source as string).replace("_", " ")}</td>}
              </tr>
            ))}
          </Table>
          <dl className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatSGD(t.subtotal as string)}</dd></div>
            <div className="flex justify-between"><dt>Discount</dt><dd>−{formatSGD(t.discount_total as string)}</dd></div>
            <div className="flex justify-between font-bold"><dt>Total paid</dt><dd>{formatSGD(t.total_amount as string)}</dd></div>
            <div className="flex justify-between text-muted"><dt>GST included</dt><dd>{formatSGD(t.tax_total as string)}</dd></div>
            {finance && <div className="flex justify-between text-muted"><dt>Known cost</dt><dd>{formatSGD(t.total_cost as string)}{!t.cost_complete && " (incomplete)"}</dd></div>}
          </dl>
        </Panel>
        <Panel title="Details">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-muted">Status</dt><dd><StatusBadge status={t.status as string} /></dd></div>
            <div><dt className="text-muted">Date (SG)</dt><dd>{fmtDateTime(t.occurred_at as Date)}</dd></div>
            <div><dt className="text-muted">Outlet</dt><dd>{t.outlet as string}</dd></div>
            <div><dt className="text-muted">Payment</dt><dd>{(t.payment as string) ?? "Not recorded"}</dd></div>
            <div><dt className="text-muted">Reference</dt><dd>{(t.reference_no as string) ?? "—"}</dd></div>
            <div><dt className="text-muted">Source</dt><dd>{t.source as string}{t.doc_no ? <> · <Link className="text-leaf-deep underline" href={`/admin/receipts/${t.source_document_id}`}>{t.doc_no as string}</Link></> : null}</dd></div>
            <div><dt className="text-muted">Recorded by</dt><dd>{(t.created_by_name as string) ?? "—"} · {fmtDateTime(t.created_at as Date)}</dd></div>
            {t.notes ? <div><dt className="text-muted">Notes</dt><dd className="whitespace-pre-wrap">{t.notes as string}</dd></div> : null}
            {t.corrected_from_no ? <div><dt className="text-muted">Corrects</dt><dd><Link className="text-leaf-deep underline" href={`/admin/sales/${t.corrected_from_id}`}>{t.corrected_from_no as string}</Link></dd></div> : null}
            {t.status === "voided" && <div className="rounded-lg bg-danger/8 p-2"><dt className="text-muted">Voided</dt><dd>{fmtDateTime(t.voided_at as Date)} by {(t.voided_by_name as string) ?? "—"}<br />Reason: {t.void_reason as string}
              {t.correction_id ? <> · <Link className="text-leaf-deep underline" href={`/admin/sales/${t.correction_id}`}>see correction</Link></> : null}</dd></div>}
          </dl>
        </Panel>
      </div>

      <Panel className="mt-6" title="Refunds & adjustments">
        {adjs.length === 0 ? <p className="text-sm text-muted">None.</p> : (
          <Table head={["Ref", "Type", "Amount", "Reason", "By", "When"]}>
            {adjs.map((a) => (
              <tr key={a.id as string}>
                <td className={td}>{a.adj_no as string}</td><td className={td}>{a.kind as string}</td>
                <td className={td + " tabular-nums"}>{formatSGD(a.revenue_amount as string)}</td><td className={td}>{a.reason as string}</td>
                <td className={td}>{(a.full_name as string) ?? "—"}</td><td className={td}>{fmtDateTime(a.created_at as Date)}</td>
              </tr>
            ))}
          </Table>
        )}
        {canAdjust && (
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <ActionForm action={adjustSaleAction} submitLabel="Record adjustment" resetOnSuccess confirm="Record this adjustment? It cannot be edited afterwards.">
              <input type="hidden" name="id" value={id} />
              <h3 className="font-semibold">Refund or adjustment</h3>
              <Select label="Type" name="kind" options={[{ value: "refund", label: "Refund (money returned)" }, { value: "correction", label: "Correction" }, { value: "write_off", label: "Write-off" }]} />
              <Select label="Direction (corrections only)" name="direction" options={[{ value: "decrease", label: "Decrease revenue" }, { value: "increase", label: "Increase revenue" }]} />
              <Field label="Amount $" name="amount" inputMode="decimal" required placeholder="0.00" />
              <Select label="Refund paid via" name="payment_method_id" options={payments} placeholder="Not recorded" />
              <Field label="Reason" name="reason" required minLength={5} maxLength={300} />
            </ActionForm>
            <ActionForm action={voidSaleAction} submitLabel="Void sale" submitVariant="danger" confirm="Void this sale? It will be excluded from reports but kept on record.">
              <input type="hidden" name="id" value={id} />
              <h3 className="font-semibold">Void this sale</h3>
              <p className="text-sm text-muted">Use for a sale entered by mistake. The record stays visible as voided.</p>
              <Field label="Reason" name="reason" required minLength={5} maxLength={300} />
            </ActionForm>
          </div>
        )}
      </Panel>
    </>
  );
}
