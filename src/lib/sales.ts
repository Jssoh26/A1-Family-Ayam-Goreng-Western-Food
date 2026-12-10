import "server-only";
import { z } from "zod";
import type { Tx } from "./db";
import { fromCents, multiplyCents, toCents } from "./money";
import { UserError } from "./safe-action";

const centsField = z.union([z.string(), z.number()]).transform((v, ctx) => {
  try {
    const c = toCents(v);
    if (c < 0) throw new Error();
    return c;
  } catch {
    ctx.addIssue({ code: "custom", message: "must be a valid non-negative amount (e.g. 6.50)" });
    return z.NEVER;
  }
});
const optCents = z.union([z.string(), z.number(), z.null()]).optional().transform((v, ctx) => {
  if (v === null || v === undefined || v === "") return null;
  try {
    const c = toCents(v);
    if (c < 0) throw new Error();
    return c;
  } catch {
    ctx.addIssue({ code: "custom", message: "must be a valid amount" });
    return z.NEVER;
  }
});

export const SaleLineSchema = z.object({
  menuItemId: z.uuid().nullable().optional(),
  name: z.string().trim().min(1, "item name is required").max(120),
  quantity: z.string().trim().regex(/^\d{1,4}(\.\d{1,2})?$/, "quantity must be a number with up to 2 decimals").refine((q) => Number(q) > 0, "quantity must be more than 0"),
  unitPrice: centsField,
  unitCost: optCents, // manual cost; when absent the menu item's current cost is snapshotted
});

export const SaleSchema = z.object({
  outletId: z.uuid("choose an outlet"),
  occurredAt: z.date("enter a valid date and time"),
  paymentMethodId: z.string().regex(/^[a-z_]+$/).nullable(),
  referenceNo: z.string().trim().max(80).nullable(),
  notes: z.string().trim().max(1000).nullable(),
  discount: centsField,
  tax: centsField,
  lines: z.array(SaleLineSchema).min(1, "add at least one item").max(200),
});
export type SaleInput = z.infer<typeof SaleSchema>;

export interface SaleOptions {
  userId: string;
  source?: "manual" | "document" | "pos_import";
  sourceDocumentId?: string | null;
  correctedFromId?: string | null;
  dedupeHash?: string | null;
  costSourceForManual?: "manual" | "document";
}

/**
 * Inserts a sale and its lines with price and cost SNAPSHOTS. Later menu
 * price/cost changes never alter this record. Totals are computed here in
 * integer cents, and the database re-checks them with constraints.
 */
export async function insertSale(tx: Tx, input: SaleInput, o: SaleOptions) {
  if (input.occurredAt.getTime() > Date.now() + 5 * 60_000) throw new UserError("The sale date can't be in the future.");
  const ids = input.lines.map((l) => l.menuItemId).filter(Boolean) as string[];
  const costs = new Map<string, string | null>();
  if (ids.length) {
    const rows = await tx`select id, current_cost from app.menu_items where id = any(${ids}::uuid[])`;
    for (const r of rows) costs.set(r.id as string, r.current_cost as string | null);
    if (rows.length !== new Set(ids).size) throw new UserError("One of the menu items no longer exists.");
  }
  const lines = input.lines.map((l) => {
    const lineTotal = multiplyCents(l.unitPrice, l.quantity);
    let unitCost: number | null = l.unitCost ?? null;
    let costSource: "menu_history" | "document" | "manual" | "unknown" = unitCost !== null ? (o.costSourceForManual ?? "manual") : "unknown";
    if (unitCost === null && l.menuItemId) {
      const c = costs.get(l.menuItemId);
      if (c !== null && c !== undefined) {
        unitCost = toCents(c);
        costSource = "menu_history";
      }
    }
    return { ...l, lineTotal, unitCost, costSource, lineCost: unitCost === null ? null : multiplyCents(unitCost, l.quantity) };
  });
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  if (input.discount > subtotal) throw new UserError("The discount can't be larger than the subtotal.");
  const total = subtotal - input.discount;
  if (input.tax > total) throw new UserError("Tax can't be larger than the total.");
  const costComplete = lines.every((l) => l.lineCost !== null);
  const knownCost = lines.reduce((s, l) => s + (l.lineCost ?? 0), 0);

  const [sale] = await tx`
    insert into app.sales_transactions
      (outlet_id, occurred_at, payment_method_id, source, source_document_id, reference_no, notes,
       subtotal, discount_total, tax_total, total_amount, total_cost, cost_complete, corrected_from_id, dedupe_hash, created_by)
    values (${input.outletId}, ${input.occurredAt}, ${input.paymentMethodId}, ${o.source ?? "manual"}, ${o.sourceDocumentId ?? null},
            ${input.referenceNo}, ${input.notes}, ${fromCents(subtotal)}, ${fromCents(input.discount)}, ${fromCents(input.tax)},
            ${fromCents(total)}, ${fromCents(knownCost)}, ${costComplete}, ${o.correctedFromId ?? null}, ${o.dedupeHash ?? null}, ${o.userId})
    returning id, txn_no`;
  for (const l of lines) {
    await tx`
      insert into app.sales_transaction_items (transaction_id, menu_item_id, item_name, quantity, unit_price, unit_cost, cost_source, line_total, line_cost)
      values (${sale.id}, ${l.menuItemId ?? null}, ${l.name}, ${l.quantity}, ${fromCents(l.unitPrice)},
              ${l.unitCost === null ? null : fromCents(l.unitCost)}, ${l.costSource}, ${fromCents(l.lineTotal)},
              ${l.lineCost === null ? null : fromCents(l.lineCost)})`;
  }
  return { id: sale.id as string, txnNo: sale.txn_no as string, total, costComplete };
}
