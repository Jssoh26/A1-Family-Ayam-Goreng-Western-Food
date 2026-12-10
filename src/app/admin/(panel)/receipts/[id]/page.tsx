import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ReExtractButton } from "@/components/admin/ReExtractButton";
import { SaleForm } from "@/components/admin/SaleForm";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, outletOptions, paymentOptions, type SP } from "@/lib/admin-query";
import { aiConfigured } from "@/lib/ai/extract";
import type { Extraction } from "@/lib/ai/schema";
import type { ValidationWarning } from "@/lib/ai/validate";
import { db } from "@/lib/db";
import { categoryOptions, supplierOptions } from "@/lib/expense-options";
import { fmtDateTime } from "@/lib/format";
import { menuOptions } from "@/lib/menu-options";
import { approveAsExpenseAction, approveAsSaleAction, rejectDocumentAction } from "../actions";

export const metadata = { title: "Review document" };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const SEV = { error: "red", warning: "yellow", info: "blue" } as const;

export default async function ReviewDocument({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const s = await requirePage("documents.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [doc] = await sql`
    select d.*, u.full_name as uploader, r.full_name as reviewer from app.documents d
      left join app.users u on u.id = d.uploaded_by left join app.users r on r.id = d.reviewed_by
     where d.id = ${id} and d.deleted_at is null`;
  if (!doc) notFound();
  const attempts = await sql`select * from app.document_extractions where document_id = ${id} order by attempt_no desc`;
  const linked = await sql`
    select 'sale' as kind, id, txn_no as no from app.sales_transactions where source_document_id = ${id}
    union all select 'expense', id, expense_no from app.expenses where receipt_document_id = ${id}`;
  const latest = attempts.find((a) => a.status === "succeeded");
  const x = (latest?.result as Extraction | undefined) ?? null;
  const warnings = (latest?.warnings as ValidationWarning[] | undefined) ?? [];
  const reviewable = ["needs_review", "uploaded", "failed"].includes(doc.status as string);
  const canApprove = s.permissions.has("documents.approve") && reviewable;
  const isSales = x ? x.document_type === "sales_receipt" || x.document_type === "sales_report" : doc.doc_type_hint === "sales_receipt" || doc.doc_type_hint === "sales_report";
  const as = (await searchParams).as === "sale" ? "sale" : (await searchParams).as === "expense" ? "expense" : isSales ? "sale" : "expense";
  const fileUrl = `/api/admin/documents/${id}/file`;
  const date = x?.transaction_date && /^\d{4}-\d{2}-\d{2}$/.test(x.transaction_date) ? x.transaction_date : "";
  const time = x?.transaction_time && /^\d{2}:\d{2}$/.test(x.transaction_time) ? x.transaction_time : "12:00";

  let approveUi: React.ReactNode = null;
  if (canApprove) {
    const [outlets, payments] = await Promise.all([outletOptions(), paymentOptions()]);
    const pay = x && x.payment_method !== "unknown" ? x.payment_method : undefined;
    if (as === "sale" && s.permissions.has("sales.create")) {
      const menu = await menuOptions();
      const byName = new Map(menu.map((m) => [norm(m.name), m]));
      approveUi = (
        <SaleForm action={approveAsSaleAction.bind(null, id)} menu={menu} outlets={outlets} payments={payments} submitLabel="Approve & create sale"
          extra={<Checkbox label="Record anyway if it looks like a duplicate" name="allow_duplicate" />}
          defaults={{
            occurredAt: date ? `${date}T${time}` : "", outletId: (doc.outlet_id as string) ?? undefined, paymentMethodId: pay,
            referenceNo: x?.document_reference ?? undefined, discount: x?.discount_total ?? "0.00", tax: x?.tax_total ?? "0.00",
            notes: `Imported from ${doc.doc_no}`,
            lines: (x?.line_items ?? []).map((li) => {
              const m = byName.get(norm(li.description));
              return { menuItemId: m?.id ?? "", name: li.description.slice(0, 120), quantity: li.quantity && Number(li.quantity) > 0 ? li.quantity : "1", unitPrice: li.unit_price ?? li.line_total ?? "" };
            }),
          }} />
      );
    } else if (as === "expense" && s.permissions.has("expenses.create")) {
      const [cats, sups] = await Promise.all([categoryOptions(), supplierOptions()]);
      const sup = x?.supplier_name ? sups.find((o) => norm(o.label) === norm(x.supplier_name!)) : undefined;
      approveUi = (
        <ActionForm action={approveAsExpenseAction.bind(null, id)} submitLabel="Approve & create expense">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" name="date" type="date" required defaultValue={date} />
            <Select label="Category" name="category_id" required options={cats} placeholder="Choose…" />
            <Field label="Description" name="description" required maxLength={300} className="sm:col-span-2"
              defaultValue={[x?.supplier_name, x?.line_items.slice(0, 3).map((l) => l.description).join(", ")].filter(Boolean).join(" — ").slice(0, 300)} />
            <Field label="Amount paid $" name="amount" required inputMode="decimal" defaultValue={x?.total_amount ?? ""} />
            <Field label="GST included $" name="tax" inputMode="decimal" defaultValue={x?.tax_total ?? "0.00"} />
            <Select label="Supplier" name="supplier_id" defaultValue={sup?.value ?? ""} options={sups} placeholder={x?.supplier_name ? `Not listed (“${x.supplier_name}”)` : "None"} />
            <Select label="Outlet" name="outlet_id" defaultValue={(doc.outlet_id as string) ?? ""} options={outlets.map((o) => ({ value: o.id, label: o.name }))} placeholder="Shared" />
            <Select label="Paid by" name="payment_method_id" defaultValue={pay ?? ""} options={payments} placeholder="Not recorded" />
            <Field label="Invoice / receipt no." name="reference_no" maxLength={80} defaultValue={x?.document_reference ?? ""} />
            <TextArea label="Notes" name="notes" rows={2} maxLength={1000} className="sm:col-span-2" defaultValue={`Imported from ${doc.doc_no}`} />
            <Checkbox label="Record anyway if it looks like a duplicate" name="allow_duplicate" className="sm:col-span-2" />
          </div>
        </ActionForm>
      );
    }
  }

  return (
    <>
      <PageHeader title={`Review ${doc.doc_no}`} back={{ href: "/admin/receipts", label: "Receipts" }}
        description={<>Uploaded by {(doc.uploader as string) ?? "—"} · {fmtDateTime(doc.created_at as Date)} · <StatusBadge status={doc.status as string} /></>}
        actions={reviewable && s.permissions.has("documents.upload") && aiConfigured() ? <ReExtractButton id={id} label={attempts.length ? "Read again with AI" : "Read with AI"} /> : null} />

      {linked.length > 0 && (
        <p className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm">Created: {linked.map((l) => (
          <Link key={l.id as string} className="font-semibold text-leaf-deep underline" href={`/admin/${l.kind === "sale" ? "sales" : "expenses"}/${l.id}`}>{l.no as string}</Link>
        ))}{doc.reviewer ? ` · approved by ${doc.reviewer}` : ""}</p>
      )}
      {doc.status === "rejected" && <p className="mb-4 rounded-xl bg-danger/10 px-4 py-3 text-sm">Rejected by {(doc.reviewer as string) ?? "—"}: {doc.review_notes as string}</p>}
      {doc.error_message ? <p role="alert" className="mb-4 rounded-xl bg-danger/10 px-4 py-3 text-sm">{doc.error_message as string}</p> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Original document">
          {doc.mime_type === "application/pdf" ? (
            <p className="text-sm">PDF · {(Number(doc.size_bytes) / 1024).toFixed(0)} KB · <a className="font-semibold text-leaf-deep underline" href={fileUrl} target="_blank" rel="noopener">Open PDF in a new tab</a></p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- private, auth-protected file; must not go through the image optimiser
            <a href={fileUrl} target="_blank" rel="noopener"><img src={fileUrl} alt={`Uploaded document ${doc.doc_no}`} className="max-h-[70vh] w-full rounded-xl border border-line object-contain" /></a>
          )}
          <p className="mt-2 text-xs text-muted">File name: {doc.original_filename as string} · kept until {String(doc.retention_until ?? "—")}</p>
        </Panel>

        <Panel title="What the AI read">
          {!x ? <p className="text-sm text-muted">{attempts.length ? "No usable result yet." : "Not read yet."} You can {reviewable ? "retry, or " : ""}enter the details manually below.</p> : (
            <>
              <p className="text-sm">Looks like a <strong>{x.document_type.replace("_", " ")}</strong> · overall confidence{" "}
                <Badge tone={x.overall_confidence >= 0.85 ? "green" : x.overall_confidence >= 0.7 ? "yellow" : "red"}>{Math.round(x.overall_confidence * 100)}%</Badge></p>
              {warnings.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {warnings.map((w, i) => <li key={i} className="flex gap-2"><Badge tone={SEV[w.severity]}>{w.severity}</Badge><span>{w.message}</span></li>)}
                </ul>
              )}
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-muted">Date / time</dt><dd>{x.transaction_date ?? "—"} {x.transaction_time ?? ""}</dd></div>
                <div><dt className="text-muted">Reference</dt><dd>{x.document_reference ?? "—"}</dd></div>
                <div><dt className="text-muted">Supplier / outlet text</dt><dd>{x.supplier_name ?? x.outlet_hint ?? "—"}</dd></div>
                <div><dt className="text-muted">Payment</dt><dd>{x.payment_method}</dd></div>
                <div><dt className="text-muted">Subtotal / discount</dt><dd>{x.subtotal ?? "—"} / {x.discount_total ?? "—"}</dd></div>
                <div><dt className="text-muted">Tax / total</dt><dd>{x.tax_total ?? "—"} / <strong>{x.total_amount ?? "—"}</strong></dd></div>
              </dl>
              {x.line_items.length > 0 && (
                <div className="mt-3"><Table head={["Item", "Qty", "Unit", "Line", "Conf."]}>
                  {x.line_items.map((l, i) => (
                    <tr key={i}><td className={td}>{l.description}</td><td className={td}>{l.quantity ?? "—"}</td><td className={td}>{l.unit_price ?? "—"}</td><td className={td}>{l.line_total ?? "—"}</td><td className={td}>{Math.round(l.confidence * 100)}%</td></tr>
                  ))}
                </Table></div>
              )}
              {x.notes && <p className="mt-2 text-xs text-muted">Reader notes: {x.notes}</p>}
            </>
          )}
        </Panel>
      </div>

      {canApprove && (
        <Panel className="mt-6" title="Check, correct and approve"
          actions={<span className="flex gap-2 text-sm">Record as:
            <Link className={as === "sale" ? "font-bold underline" : "text-leaf-deep"} href="?as=sale">Sale</Link>
            <Link className={as === "expense" ? "font-bold underline" : "text-leaf-deep"} href="?as=expense">Expense</Link></span>}>
          <p className="mb-4 text-sm text-muted">Compare each field against the original. Fields are pre-filled from the AI reading — edit anything that&apos;s wrong. Approving creates the record and is logged under your name.</p>
          {approveUi ?? <p className="text-sm text-muted">You don&apos;t have permission to create this record type.</p>}
        </Panel>
      )}
      {canApprove && (
        <Panel className="mt-6" title="Reject">
          <ActionForm action={rejectDocumentAction} submitLabel="Reject document" submitVariant="danger" confirm="Reject this document? No records will be created.">
            <input type="hidden" name="document_id" value={id} />
            <Field label="Reason" name="notes" required maxLength={500} placeholder="e.g. duplicate photo, not a business receipt" />
          </ActionForm>
        </Panel>
      )}

      <Panel className="mt-6" title="Processing history">
        {attempts.length === 0 ? <p className="text-sm text-muted">No AI attempts.</p> : (
          <Table head={["Attempt", "When", "Model", "Result", "Confidence", "Tokens (in/out)", "Time"]}>
            {attempts.map((a) => (
              <tr key={a.id as string}>
                <td className={td}>#{a.attempt_no as number}</td><td className={td}>{fmtDateTime(a.created_at as Date)}</td>
                <td className={td + " text-xs"}>{a.model as string}</td><td className={td}><StatusBadge status={a.status === "succeeded" ? "completed" : (a.status as string)} />{a.error_message ? <span className="block text-xs text-muted">{a.error_message as string}</span> : null}</td>
                <td className={td}>{a.overall_confidence === null ? "—" : `${Math.round(Number(a.overall_confidence) * 100)}%`}</td>
                <td className={td}>{a.input_tokens ?? "—"} / {a.output_tokens ?? "—"}</td><td className={td}>{a.duration_ms ? `${(Number(a.duration_ms) / 1000).toFixed(1)}s` : "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
