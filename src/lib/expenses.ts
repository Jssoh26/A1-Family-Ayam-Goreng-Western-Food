import "server-only";
import { z } from "zod";
import type { Tx } from "./db";
import { fromCents, toCents } from "./money";
import { UserError } from "./safe-action";

const amount = (allowZero: boolean) => z.string().transform((v, ctx) => {
  try {
    const c = toCents(v || (allowZero ? "0" : ""));
    if (c < 0 || (!allowZero && c === 0)) throw new Error();
    return c;
  } catch {
    ctx.addIssue({ code: "custom", message: allowZero ? "must be a valid amount" : "must be more than 0 (e.g. 25.80)" });
    return z.NEVER;
  }
});

export const ExpenseSchema = z.object({
  outletId: z.uuid().nullable(),
  categoryId: z.uuid("choose a category"),
  supplierId: z.uuid().nullable(),
  description: z.string().trim().min(2, "describe the expense").max(300),
  amount: amount(false),
  tax: amount(true),
  occurredAt: z.date("enter a valid date"),
  paymentMethodId: z.string().regex(/^[a-z_]+$/).nullable(),
  referenceNo: z.string().trim().max(80).nullable(),
  notes: z.string().trim().max(1000).nullable(),
});
export type ExpenseInput = z.infer<typeof ExpenseSchema>;

export async function insertExpense(tx: Tx, e: ExpenseInput, o: { userId: string; source?: "manual" | "document"; receiptDocumentId?: string | null; dedupeHash?: string | null }) {
  if (e.occurredAt.getTime() > Date.now() + 5 * 60_000) throw new UserError("The expense date can't be in the future.");
  if (e.tax > e.amount) throw new UserError("Tax can't exceed the amount.");
  const [cat] = await tx`select is_active from app.expense_categories where id = ${e.categoryId}`;
  if (!cat?.is_active) throw new UserError("That category is not active.");
  const [row] = await tx`
    insert into app.expenses (outlet_id, category_id, supplier_id, description, amount, tax_amount, occurred_at, payment_method_id,
                              receipt_document_id, reference_no, notes, source, dedupe_hash, created_by)
    values (${e.outletId}, ${e.categoryId}, ${e.supplierId}, ${e.description}, ${fromCents(e.amount)}, ${fromCents(e.tax)}, ${e.occurredAt},
            ${e.paymentMethodId}, ${o.receiptDocumentId ?? null}, ${e.referenceNo}, ${e.notes}, ${o.source ?? "manual"}, ${o.dedupeHash ?? null}, ${o.userId})
    returning id, expense_no`;
  return { id: row.id as string, expenseNo: row.expense_no as string };
}

/** Same date + amount + supplier/reference already recorded? (warn, don't block) */
export async function findSimilarExpense(tx: Tx, e: ExpenseInput) {
  const [row] = await tx`
    select expense_no from app.expenses
     where status = 'recorded' and amount = ${fromCents(e.amount)}
       and (occurred_at at time zone 'Asia/Singapore')::date = (${e.occurredAt}::timestamptz at time zone 'Asia/Singapore')::date
       and (supplier_id is not distinct from ${e.supplierId}::uuid or (reference_no is not null and reference_no = ${e.referenceNo}))
     limit 1`;
  return (row?.expense_no as string) ?? null;
}
