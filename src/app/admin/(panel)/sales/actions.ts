"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { fromSgLocalInput } from "@/lib/format";
import { fromCents, toCents } from "@/lib/money";
import { optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { insertSale, SaleSchema } from "@/lib/sales";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { saleFilters } from "@/lib/lists/sales";

export const createSaleAction = safeAction("sales.create", async (fd) => {
  const s = await requireAction("sales.create");
  let rawLines: unknown;
  try { rawLines = JSON.parse(str(fd, "lines") || "[]"); } catch { throw new UserError("The item list couldn't be read. Please try again."); }
  const input = SaleSchema.parse({
    outletId: str(fd, "outlet_id"),
    occurredAt: fromSgLocalInput(str(fd, "occurred_at")),
    paymentMethodId: optStr(fd, "payment_method_id"),
    referenceNo: optStr(fd, "reference_no"),
    notes: optStr(fd, "notes"),
    discount: str(fd, "discount") || "0",
    tax: str(fd, "tax") || "0",
    lines: rawLines,
  });
  const correctedFrom = optStr(fd, "corrected_from");
  if (correctedFrom) {
    await requireAction("sales.adjust");
    z.uuid().parse(correctedFrom);
  }
  const result = await db().begin(async (tx) => {
    if (correctedFrom) {
      const [orig] = await tx`select id, txn_no, status from app.sales_transactions where id = ${correctedFrom} for update`;
      if (!orig || orig.status !== "completed") throw new UserError("The original sale is already voided or doesn't exist.");
    }
    const sale = await insertSale(tx, input, { userId: s.user.id, correctedFromId: correctedFrom });
    if (correctedFrom) {
      await tx`update app.sales_transactions set status = 'voided', voided_at = now(), voided_by = ${s.user.id},
                 void_reason = ${"Corrected by " + sale.txnNo} where id = ${correctedFrom}`;
    }
    await auditTx(tx, {
      actorUserId: s.user.id, actorLabel: s.user.email, action: correctedFrom ? "sales.correct" : "sales.create",
      resourceType: "sales_transaction", resourceId: sale.id,
      metadata: { txn_no: sale.txnNo, total: fromCents(sale.total), lines: input.lines.length, corrected_from: correctedFrom },
    });
    return sale;
  });
  if (!correctedFrom && fd.get("_from") === "list") return ok(`Sale ${result.txnNo} recorded.`, { href: `/admin/sales/${result.id}`, hrefLabel: "View" });
  redirect(`/admin/sales/${result.id}?saved=1`);
});

export const voidSaleAction = safeAction("sales.void", async (fd) => {
  const s = await requireAction("sales.adjust");
  const id = z.uuid().parse(str(fd, "id"));
  const reason = z.string().trim().min(5, "Give a reason of at least 5 characters").max(300).parse(str(fd, "reason"));
  await db().begin(async (tx) => {
    const [row] = await tx`update app.sales_transactions set status = 'voided', voided_at = now(), voided_by = ${s.user.id}, void_reason = ${reason}
                           where id = ${id} and status = 'completed' returning txn_no`;
    if (!row) throw new UserError("This sale is already voided.");
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "sales.void", resourceType: "sales_transaction", resourceId: id, metadata: { txn_no: row.txn_no, reason } });
  });
  return ok("Sale voided. The original record is kept for the audit trail.");
});

export const adjustSaleAction = safeAction("sales.adjust", async (fd) => {
  const s = await requireAction("sales.adjust");
  const id = z.uuid().parse(str(fd, "id"));
  const kind = z.enum(["refund", "correction", "write_off"]).parse(str(fd, "kind"));
  const reason = z.string().trim().min(5, "Give a reason of at least 5 characters").max(300).parse(str(fd, "reason"));
  let amount: number;
  try { amount = toCents(str(fd, "amount")); } catch { throw new UserError("Enter a valid amount, e.g. 6.50"); }
  if (amount <= 0) throw new UserError("Enter a positive amount; refunds are recorded as negative revenue automatically.");
  const direction = kind === "correction" && str(fd, "direction") === "increase" ? 1 : -1;
  await db().begin(async (tx) => {
    const [t] = await tx`select outlet_id, total_amount, status, txn_no from app.sales_transactions where id = ${id} for update`;
    if (!t || t.status !== "completed") throw new UserError("Adjustments can only be made to completed sales.");
    if (kind === "refund") {
      const [{ refunded }] = await tx`select coalesce(-sum(revenue_amount), 0)::text as refunded from app.financial_adjustments where transaction_id = ${id} and kind = 'refund'`;
      if (toCents(refunded as string) + amount > toCents(t.total_amount as string)) throw new UserError("Total refunds can't exceed the amount paid for this sale.");
    }
    const [adj] = await tx`
      insert into app.financial_adjustments (transaction_id, outlet_id, kind, revenue_amount, cost_amount, payment_method_id, reason, created_by)
      values (${id}, ${t.outlet_id}, ${kind}, ${fromCents(direction * amount)}, 0, ${optStr(fd, "payment_method_id")}, ${reason}, ${s.user.id})
      returning adj_no`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `sales.${kind}`, resourceType: "sales_transaction", resourceId: id,
      metadata: { txn_no: t.txn_no, adj_no: adj.adj_no, amount: fromCents(direction * amount), reason } });
  });
  return ok(`${kind === "refund" ? "Refund" : kind === "write_off" ? "Write-off" : "Correction"} recorded as a separate adjustment.`);
});

/**
 * Row/bulk "delete" for sales: void with a reason. Sales are never deleted or edited; a voided
 * sale stays on record (excluded from reports) and the database refuses deletes outright.
 */
export const saleBulkAction = safeBulk("sales", async (input) => {
  const s = await requireAction("sales.adjust");
  z.literal("void").parse(input.op);
  const reason = z.string().trim().min(5, "Give a reason of at least 5 characters").max(300).parse(input.reason ?? "");
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select t.id from app.sales_transactions t where ${saleFilters(sql, sp).where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = await tx`update app.sales_transactions set status = 'voided', voided_at = now(), voided_by = ${s.user.id}, void_reason = ${reason}
                        where id = any(${ids}::uuid[]) and status = 'completed' returning id, txn_no`;
    for (const x of r) {
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "sales.void", resourceType: "sales_transaction", resourceId: x.id as string, metadata: { txn_no: x.txn_no, reason, bulk: ids.length > 1 } });
    }
    return r;
  });
  const skipped = ids.length - rows.length;
  return ok(`${plural(rows.length, "sale")} voided and kept on record.${skipped ? ` ${skipped} already voided.` : ""}`);
});
