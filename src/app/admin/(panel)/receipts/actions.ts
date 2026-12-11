"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { sha256Hex } from "@/lib/crypto";
import { ExpenseSchema, insertExpense } from "@/lib/expenses";
import { fromSgLocalInput } from "@/lib/format";
import { fromCents, multiplyCents } from "@/lib/money";
import { parseSgDate, sgDateString } from "@/lib/periods";
import { bool, optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { insertSale, SaleSchema } from "@/lib/sales";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { documentFilters } from "@/lib/lists/documents";
import { transactionFingerprint } from "@/lib/ai/validate";

async function lockReviewable(tx: Tx, docId: string) {
  const [d] = await tx`select id, doc_no, status from app.documents where id = ${docId} and deleted_at is null for update`;
  if (!d) throw new UserError("Document not found.");
  if (!["needs_review", "uploaded", "failed"].includes(d.status as string)) throw new UserError(`This document is already ${d.status}.`);
  return d;
}

export async function approveAsSaleAction(docId: string, _p: unknown, fd: FormData) {
  return approveSale(null, withId(fd, docId));
}
const withId = (fd: FormData, id: string) => { fd.set("document_id", id); return fd; };

const approveSale = safeAction("documents.approve_sale", async (fd) => {
  const s = await requireAction(["documents.approve", "sales.create"]);
  const docId = z.uuid().parse(str(fd, "document_id"));
  let rawLines: unknown;
  try { rawLines = JSON.parse(str(fd, "lines") || "[]"); } catch { throw new UserError("The item list couldn't be read."); }
  const input = SaleSchema.parse({
    outletId: str(fd, "outlet_id"), occurredAt: fromSgLocalInput(str(fd, "occurred_at")),
    paymentMethodId: optStr(fd, "payment_method_id"), referenceNo: optStr(fd, "reference_no"), notes: optStr(fd, "notes"),
    discount: str(fd, "discount") || "0", tax: str(fd, "tax") || "0", lines: rawLines,
  });
  const result = await db().begin(async (tx) => {
    const d = await lockReviewable(tx, docId);
    const subtotal = input.lines.reduce((a, l) => a + multiplyCents(l.unitPrice, l.quantity), 0);
    const dedupe = sha256Hex(transactionFingerprint({ date: sgDateString(input.occurredAt), total: fromCents(subtotal - input.discount), reference: input.referenceNo, outletId: input.outletId }));
    const [dup] = await tx`select txn_no from app.sales_transactions where dedupe_hash = ${dedupe} and status = 'completed' limit 1`;
    if (dup && !bool(fd, "allow_duplicate")) throw new UserError(`Possible duplicate: sale ${dup.txn_no} has the same date, total, reference and outlet. Tick "Record anyway" only if it's genuinely separate.`);
    const sale = await insertSale(tx, input, { userId: s.user.id, source: "document", sourceDocumentId: docId, dedupeHash: dedupe });
    await tx`update app.documents set status = 'approved', reviewed_by = ${s.user.id}, reviewed_at = now(), outlet_id = coalesce(outlet_id, ${input.outletId}) where id = ${docId}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "documents.approve", resourceType: "document", resourceId: docId,
      metadata: { doc_no: d.doc_no, created: "sale", txn_no: sale.txnNo, total: fromCents(sale.total), duplicate_override: Boolean(dup) } });
    return sale;
  });
  redirect(`/admin/sales/${result.id}?saved=1`);
});

export async function approveAsExpenseAction(docId: string, _p: unknown, fd: FormData) {
  return approveExpense(null, withId(fd, docId));
}

const approveExpense = safeAction("documents.approve_expense", async (fd) => {
  const s = await requireAction(["documents.approve", "expenses.create"]);
  const docId = z.uuid().parse(str(fd, "document_id"));
  const input = ExpenseSchema.parse({
    outletId: optStr(fd, "outlet_id"), categoryId: str(fd, "category_id"), supplierId: optStr(fd, "supplier_id"),
    description: str(fd, "description"), amount: str(fd, "amount"), tax: str(fd, "tax"),
    occurredAt: parseSgDate(str(fd, "date")), paymentMethodId: optStr(fd, "payment_method_id"),
    referenceNo: optStr(fd, "reference_no"), notes: optStr(fd, "notes"),
  });
  const result = await db().begin(async (tx) => {
    const d = await lockReviewable(tx, docId);
    const dedupe = sha256Hex(transactionFingerprint({ date: sgDateString(input.occurredAt), total: fromCents(input.amount), reference: input.referenceNo, outletId: input.supplierId }));
    const [dup] = await tx`select expense_no from app.expenses where dedupe_hash = ${dedupe} and status = 'recorded' limit 1`;
    if (dup && !bool(fd, "allow_duplicate")) throw new UserError(`Possible duplicate: expense ${dup.expense_no} has the same date, amount, supplier and reference. Tick "Record anyway" only if it's genuinely separate.`);
    const e = await insertExpense(tx, input, { userId: s.user.id, source: "document", receiptDocumentId: docId, dedupeHash: dedupe });
    await tx`update app.documents set status = 'approved', reviewed_by = ${s.user.id}, reviewed_at = now() where id = ${docId}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "documents.approve", resourceType: "document", resourceId: docId,
      metadata: { doc_no: d.doc_no, created: "expense", expense_no: e.expenseNo, amount: fromCents(input.amount), duplicate_override: Boolean(dup) } });
    return e;
  });
  redirect(`/admin/expenses/${result.id}?saved=1`);
});

export const rejectDocumentAction = safeAction("documents.reject", async (fd) => {
  const s = await requireAction("documents.approve");
  const docId = z.uuid().parse(str(fd, "document_id"));
  const notes = z.string().trim().min(3, "Say briefly why").max(500).parse(str(fd, "notes"));
  await db().begin(async (tx) => {
    const d = await lockReviewable(tx, docId);
    await tx`update app.documents set status = 'rejected', reviewed_by = ${s.user.id}, reviewed_at = now(), review_notes = ${notes} where id = ${docId}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "documents.reject", resourceType: "document", resourceId: docId, metadata: { doc_no: d.doc_no, notes } });
  });
  return ok("Document rejected. No records were created.");
});

/**
 * Row/bulk actions. Approved documents are evidence for sales and expenses and are never removed
 * here. Others can be rejected (with a reason) or removed from the list (soft delete: the row and
 * file are kept, marked deleted, so the audit trail stays intact).
 */
export const documentBulkAction = safeBulk("documents", async (input) => {
  const s = await requireAction("documents.approve");
  const op = z.enum(["reject", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select d.id from app.documents d where ${documentFilters(sql, sp).where} limit ${limit}`);
  const reason = op === "reject" ? z.string().trim().min(3, "Say briefly why").max(300).parse(input.reason ?? "") : (input.reason ?? null);
  const rows = await sql.begin(async (tx) => {
    const r = op === "reject"
      ? await tx`update app.documents set status = 'rejected', reviewed_by = ${s.user.id}, reviewed_at = now(), review_notes = ${reason}
                  where id = any(${ids}::uuid[]) and deleted_at is null and status in ('needs_review', 'uploaded', 'failed') returning id, doc_no`
      : await tx`update app.documents set deleted_at = now() where id = any(${ids}::uuid[]) and deleted_at is null and status <> 'approved' and status <> 'processing' returning id, doc_no`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `documents.bulk_${op}`, resourceType: "document", metadata: { doc_nos: r.map((x) => x.doc_no), reason } });
    return r;
  });
  const skipped = ids.length - rows.length;
  return ok(`${plural(rows.length, "document")} ${op === "reject" ? "rejected" : "removed"}.${skipped ? ` ${skipped} skipped (approved or still processing).` : ""}`);
});
