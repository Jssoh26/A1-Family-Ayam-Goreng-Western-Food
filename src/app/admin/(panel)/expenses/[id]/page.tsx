import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { StatusBadge } from "@/components/ui/Badge";
import { Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { categoryOptions, kindLabel, supplierOptions } from "@/lib/expense-options";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { formatSGD } from "@/lib/money";
import { updateExpenseDetailsAction, voidExpenseAction } from "../actions";

export const metadata = { title: "Expense" };

export default async function ExpenseDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const s = await requirePage("expenses.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [e] = await db()`
    select e.*, c.name as category, c.kind, o.name as outlet, sp.name as supplier, p.name as payment, d.doc_no,
           cu.full_name as created_by_name, vu.full_name as voided_by_name
      from app.expenses e join app.expense_categories c on c.id = e.category_id
      left join app.outlets o on o.id = e.outlet_id left join app.suppliers sp on sp.id = e.supplier_id
      left join app.payment_methods p on p.id = e.payment_method_id left join app.documents d on d.id = e.receipt_document_id
      left join app.users cu on cu.id = e.created_by left join app.users vu on vu.id = e.voided_by
     where e.id = ${id}`;
  if (!e) notFound();
  const manage = s.permissions.has("expenses.manage") && e.status === "recorded";
  const [cats, sups] = manage ? await Promise.all([categoryOptions(false), supplierOptions()]) : [[], []];
  const saved = (await searchParams).saved;
  return (
    <>
      <PageHeader title={`Expense ${e.expense_no}`} back={{ href: "/admin/expenses", label: "Expenses" }} />
      {saved && <p role="status" className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">Expense saved.</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Details">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted">Amount</dt><dd className="text-lg font-bold">{formatSGD(e.amount as string)}</dd></div>
            <div><dt className="text-muted">GST included</dt><dd>{formatSGD(e.tax_amount as string)}</dd></div>
            <div><dt className="text-muted">Date</dt><dd>{fmtDate(e.occurred_at as Date)}</dd></div>
            <div><dt className="text-muted">Status</dt><dd><StatusBadge status={e.status as string} /></dd></div>
            <div className="col-span-2"><dt className="text-muted">Description</dt><dd>{e.description as string}</dd></div>
            <div><dt className="text-muted">Category</dt><dd>{e.category as string} · {kindLabel(e.kind as string)}</dd></div>
            <div><dt className="text-muted">Supplier</dt><dd>{(e.supplier as string) ?? "—"}</dd></div>
            <div><dt className="text-muted">Outlet</dt><dd>{(e.outlet as string) ?? "Shared"}</dd></div>
            <div><dt className="text-muted">Paid by</dt><dd>{(e.payment as string) ?? "—"}</dd></div>
            <div><dt className="text-muted">Reference</dt><dd>{(e.reference_no as string) ?? "—"}</dd></div>
            <div><dt className="text-muted">Receipt</dt><dd>{e.doc_no ? <Link className="text-leaf-deep underline" href={`/admin/receipts/${e.receipt_document_id}`}>{e.doc_no as string}</Link> : "None"}</dd></div>
            <div className="col-span-2"><dt className="text-muted">Recorded</dt><dd>{(e.created_by_name as string) ?? "—"} · {fmtDateTime(e.created_at as Date)} · source: {e.source as string}</dd></div>
            {e.notes ? <div className="col-span-2"><dt className="text-muted">Notes</dt><dd className="whitespace-pre-wrap">{e.notes as string}</dd></div> : null}
            {e.status === "voided" && <div className="col-span-2 rounded-lg bg-danger/8 p-2"><dt className="text-muted">Voided</dt><dd>{fmtDateTime(e.voided_at as Date)} by {(e.voided_by_name as string) ?? "—"} — {e.void_reason as string}</dd></div>}
          </dl>
        </Panel>
        {manage && (
          <div className="space-y-6">
            <Panel title="Edit details">
              <p className="mb-3 text-xs text-muted">The amount and date can&apos;t be edited — void this expense and enter a new one, so the change is traceable.</p>
              <ActionForm action={updateExpenseDetailsAction} submitLabel="Save changes" confirm="Save these details? The amount and date can't be changed here (void and re-enter instead).">
                <input type="hidden" name="id" value={id} />
                <Field label="Description" name="description" defaultValue={e.description as string} required maxLength={300} />
                <Select label="Category" name="category_id" defaultValue={e.category_id as string} options={cats} />
                <Select label="Supplier" name="supplier_id" defaultValue={(e.supplier_id as string) ?? ""} options={sups} placeholder="None" />
                <Field label="Reference" name="reference_no" defaultValue={(e.reference_no as string) ?? ""} maxLength={80} />
                <TextArea label="Notes" name="notes" defaultValue={(e.notes as string) ?? ""} maxLength={1000} rows={2} />
              </ActionForm>
            </Panel>
            <Panel title="Void">
              <ActionForm action={voidExpenseAction} submitLabel="Void expense" submitVariant="danger" confirm="Void this expense? It will be excluded from reports but kept on record.">
                <input type="hidden" name="id" value={id} />
                <Field label="Reason" name="reason" required minLength={5} maxLength={300} />
              </ActionForm>
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}
