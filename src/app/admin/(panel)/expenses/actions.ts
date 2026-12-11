"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { storeDocument } from "@/lib/documents";
import { ExpenseSchema, findSimilarExpense, insertExpense } from "@/lib/expenses";
import { fromCents } from "@/lib/money";
import { parseSgDate } from "@/lib/periods";
import { bool, optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { expenseFilters } from "@/lib/lists/expenses";
import { simpleFilters } from "@/lib/lists/simple";

export const createExpenseAction = safeAction("expenses.create", async (fd) => {
  const s = await requireAction("expenses.create");
  const input = ExpenseSchema.parse({
    outletId: optStr(fd, "outlet_id"), categoryId: str(fd, "category_id"), supplierId: optStr(fd, "supplier_id"),
    description: str(fd, "description"), amount: str(fd, "amount"), tax: str(fd, "tax"),
    occurredAt: parseSgDate(str(fd, "date")), paymentMethodId: optStr(fd, "payment_method_id"),
    referenceNo: optStr(fd, "reference_no"), notes: optStr(fd, "notes"),
  });
  const file = fd.get("receipt");
  let docId: string | null = null;
  if (file instanceof File && file.size > 0) {
    await requireAction("documents.upload");
    const r = await storeDocument(file, { userId: s.user.id, outletId: input.outletId, hint: "expense_receipt", status: "approved" });
    if (!r.ok) throw new UserError(`Receipt not attached: ${r.error}`);
    docId = r.id;
  }
  const result = await db().begin(async (tx) => {
    const similar = await findSimilarExpense(tx, input);
    if (similar && !bool(fd, "allow_duplicate")) {
      throw new UserError(`This looks like a duplicate of ${similar} (same date, amount and supplier/reference). Tick "Record anyway" if it's genuinely separate.`);
    }
    const e = await insertExpense(tx, input, { userId: s.user.id, receiptDocumentId: docId });
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.create", resourceType: "expense", resourceId: e.id,
      metadata: { expense_no: e.expenseNo, amount: fromCents(input.amount), receipt: docId, duplicate_override: Boolean(similar) } });
    return e;
  });
  if (fd.get("_from") === "list") return ok(`Expense ${result.expenseNo} recorded.`, { href: `/admin/expenses/${result.id}`, hrefLabel: "View" });
  redirect(`/admin/expenses/${result.id}?saved=1`);
});

export const voidExpenseAction = safeAction("expenses.void", async (fd) => {
  const s = await requireAction("expenses.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const reason = z.string().trim().min(5, "Give a reason of at least 5 characters").max(300).parse(str(fd, "reason"));
  await db().begin(async (tx) => {
    const [row] = await tx`update app.expenses set status = 'voided', voided_at = now(), voided_by = ${s.user.id}, void_reason = ${reason}, updated_by = ${s.user.id}
                           where id = ${id} and status = 'recorded' returning expense_no`;
    if (!row) throw new UserError("This expense is already voided.");
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.void", resourceType: "expense", resourceId: id, metadata: { expense_no: row.expense_no, reason } });
  });
  return ok("Expense voided. The record is kept for the audit trail.");
});

/** Non-financial fields only; amounts are changed by voiding and re-entering. */
export const updateExpenseDetailsAction = safeAction("expenses.update", async (fd) => {
  const s = await requireAction("expenses.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const data = z.object({
    description: z.string().trim().min(2).max(300), categoryId: z.uuid(), supplierId: z.uuid().nullable(),
    referenceNo: z.string().trim().max(80).nullable(), notes: z.string().trim().max(1000).nullable(),
  }).parse({ description: str(fd, "description"), categoryId: str(fd, "category_id"), supplierId: optStr(fd, "supplier_id"), referenceNo: optStr(fd, "reference_no"), notes: optStr(fd, "notes") });
  await db().begin(async (tx) => {
    const [before] = await tx`select description, category_id, supplier_id, reference_no, notes from app.expenses where id = ${id} and status = 'recorded' for update`;
    if (!before) throw new UserError("Only recorded (not voided) expenses can be edited.");
    await tx`update app.expenses set description = ${data.description}, category_id = ${data.categoryId}, supplier_id = ${data.supplierId},
               reference_no = ${data.referenceNo}, notes = ${data.notes}, updated_by = ${s.user.id} where id = ${id}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.update", resourceType: "expense", resourceId: id, metadata: { before, after: data } });
  });
  return ok("Expense details updated.");
});

export const saveCategoryAction = safeAction("expenses.category", async (fd) => {
  const s = await requireAction("expenses.manage");
  const id = optStr(fd, "id");
  if (id) z.uuid().parse(id);
  const data = z.object({
    name: z.string().trim().min(2).max(60),
    kind: z.enum(["direct_cost", "operating", "capital"]),
    description: z.string().trim().max(300).nullable(),
    isActive: z.boolean(),
  }).parse({ name: str(fd, "name"), kind: str(fd, "kind"), description: optStr(fd, "description"), isActive: id ? bool(fd, "is_active") : true });
  if (id) {
    await db().begin(async (tx) => {
      const [before] = await tx`select name, kind, is_active, (select count(*) from app.expenses e where e.category_id = c.id)::int as used from app.expense_categories c where id = ${id} for update`;
      if (!before) throw new UserError("Category not found.");
      // Changing the type would silently reclassify past expenses in profit reports.
      if (before.kind !== data.kind && (before.used as number) > 0) throw new UserError("This category already has expenses, so its type can't change (it would alter past profit reports). Create a new category instead.");
      await tx`update app.expense_categories set name = ${data.name}, kind = ${data.kind}, description = ${data.description}, is_active = ${data.isActive} where id = ${id}`;
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.category_update", resourceType: "expense_category", resourceId: id, metadata: { from: { name: before.name, kind: before.kind, active: before.is_active }, to: data } });
    });
    return ok(`Category "${data.name}" saved.`);
  }
  const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "category";
  const [row] = await db()`insert into app.expense_categories (slug, name, kind, description, is_system) values (${slug}, ${data.name}, ${data.kind}, ${data.description}, false) returning id`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.category_create", resourceType: "expense_category", resourceId: row.id as string, metadata: data });
  return ok(`Category "${data.name}" added.`);
});

export const toggleCategoryAction = safeAction("expenses.category_toggle", async (fd) => {
  const s = await requireAction("expenses.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const [row] = await db()`update app.expense_categories set is_active = not is_active where id = ${id} returning name, is_active`;
  if (!row) throw new UserError("Category not found.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.category_toggle", resourceType: "expense_category", resourceId: id, metadata: { active: row.is_active } });
  return ok(`${row.name} is now ${row.is_active ? "active" : "hidden from new expenses"}.`);
});

export const saveSupplierAction = safeAction("expenses.supplier", async (fd) => {
  const s = await requireAction("expenses.manage");
  const id = optStr(fd, "id");
  if (id) z.uuid().parse(id);
  const data = z.object({
    name: z.string().trim().min(2).max(120), contact: z.string().trim().max(120).nullable(),
    phone: z.string().trim().max(40).nullable(), email: z.email().nullable(), notes: z.string().trim().max(500).nullable(), isActive: z.boolean(),
  }).parse({ name: str(fd, "name"), contact: optStr(fd, "contact"), phone: optStr(fd, "phone"), email: optStr(fd, "email"), notes: optStr(fd, "notes"), isActive: id ? bool(fd, "is_active") : true });
  if (id) {
    const [row] = await db()`update app.suppliers set name = ${data.name}, contact = ${data.contact}, phone = ${data.phone}, email = ${data.email}, notes = ${data.notes}, is_active = ${data.isActive}
                             where id = ${id} returning id`;
    if (!row) throw new UserError("Supplier not found.");
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.supplier_update", resourceType: "supplier", resourceId: id, metadata: { name: data.name, active: data.isActive } });
    return ok(`Supplier "${data.name}" saved.`);
  }
  const [row] = await db()`insert into app.suppliers (name, contact, phone, email, notes) values (${data.name}, ${data.contact}, ${data.phone}, ${data.email}, ${data.notes}) returning id`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.supplier_create", resourceType: "supplier", resourceId: row.id as string, metadata: { name: data.name } });
  return ok(`Supplier "${data.name}" added.`);
});

/**
 * Category row/bulk actions. Categories are hidden rather than deleted once expenses use them;
 * only unused custom categories can be deleted. Built-in categories can't be deleted.
 */
export const expenseCategoryBulkAction = safeBulk("expense_categories", async (input) => {
  const s = await requireAction("expenses.manage");
  const op = z.enum(["hide", "show", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select c.id from app.expense_categories c where ${simpleFilters(sql, sp, "c").where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = op === "delete"
      ? await tx`delete from app.expense_categories c where id = any(${ids}::uuid[]) and not is_system and not exists (select 1 from app.expenses e where e.category_id = c.id) returning id, name`
      : await tx`update app.expense_categories set is_active = ${op === "show"} where id = any(${ids}::uuid[]) returning id, name`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `expenses.category_bulk_${op}`, resourceType: "expense_category", metadata: { names: r.map((x) => x.name) } });
    return r;
  });
  const skipped = ids.length - rows.length;
  return ok(`${plural(rows.length, "category").replace("categorys", "categories")} ${op === "delete" ? "deleted" : op === "hide" ? "hidden from new expenses" : "shown again"}.${skipped && op === "delete" ? ` ${skipped} kept because they are built-in or already used by expenses (hide them instead).` : ""}`);
});

/** Supplier row/bulk actions. Suppliers used by expenses can only be deactivated, not deleted. */
export const supplierBulkAction = safeBulk("suppliers", async (input) => {
  const s = await requireAction("expenses.manage");
  const op = z.enum(["deactivate", "activate", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select x.id from app.suppliers x where ${simpleFilters(sql, sp, "x").where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = op === "delete"
      ? await tx`delete from app.suppliers x where id = any(${ids}::uuid[]) and not exists (select 1 from app.expenses e where e.supplier_id = x.id) returning id, name`
      : await tx`update app.suppliers set is_active = ${op === "activate"} where id = any(${ids}::uuid[]) returning id, name`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `expenses.supplier_bulk_${op}`, resourceType: "supplier", metadata: { names: r.map((x) => x.name) } });
    return r;
  });
  const skipped = ids.length - rows.length;
  return ok(`${plural(rows.length, "supplier")} ${op === "delete" ? "deleted" : op === "deactivate" ? "deactivated" : "re-activated"}.${skipped && op === "delete" ? ` ${skipped} kept because expenses refer to them (deactivate them instead).` : ""}`);
});

/** Row/bulk "delete" for expenses: void with a reason. Expenses are never deleted (the database refuses it). */
export const expenseBulkAction = safeBulk("expenses", async (input) => {
  const s = await requireAction("expenses.manage");
  z.literal("void").parse(input.op);
  const reason = z.string().trim().min(5, "Give a reason of at least 5 characters").max(300).parse(input.reason ?? "");
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select e.id from app.expenses e where ${expenseFilters(sql, sp).where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = await tx`update app.expenses set status = 'voided', voided_at = now(), voided_by = ${s.user.id}, void_reason = ${reason}, updated_by = ${s.user.id}
                        where id = any(${ids}::uuid[]) and status = 'recorded' returning id, expense_no`;
    for (const x of r) {
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "expenses.void", resourceType: "expense", resourceId: x.id as string, metadata: { expense_no: x.expense_no, reason, bulk: ids.length > 1 } });
    }
    return r;
  });
  const skipped = ids.length - rows.length;
  return ok(`${plural(rows.length, "expense")} voided and kept on record.${skipped ? ` ${skipped} already voided.` : ""}`);
});
