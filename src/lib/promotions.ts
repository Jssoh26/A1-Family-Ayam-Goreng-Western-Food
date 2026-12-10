import "server-only";
import type { Tx } from "./db";
import { hmacHex } from "./crypto";
import { fromCents, toCents, toCentsOrNull } from "./money";
import { evaluatePromotion, normalizeSgPhone, type Evaluation } from "./promotions-calc";
import { UserError } from "./safe-action";

export interface RedeemInput { code: string; outletId: string; orderAmount: number; eligibleAmount: number | null; phone: string | null; transactionId: string | null }

/**
 * Checks (and optionally confirms) a redemption inside a transaction that
 * locks the promotion row, so concurrent redemptions can't exceed limits.
 */
export async function checkOrRedeem(tx: Tx, input: RedeemInput, confirm: boolean, userId: string) {
  const code = input.code.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9]{4,24}$/.test(code)) throw new UserError("That doesn't look like a valid code.");
  const [p] = await tx`
    select p.*, fi.price::text as free_item_price from app.promotions p left join app.menu_items fi on fi.id = p.free_item_id
     where p.code = ${code} and p.status <> 'archived' order by p.created_at desc limit 1 for update of p`;
  if (!p) throw new UserError("Code not found.");
  const outlets = await tx`select outlet_id from app.promotion_outlets where promotion_id = ${p.id}`;
  const [{ n }] = await tx`select count(*)::int as n from app.promotion_redemptions where promotion_id = ${p.id} and status = 'confirmed'`;
  let customerHash: string | null = null;
  if (input.phone) {
    const norm = normalizeSgPhone(input.phone);
    if (!norm) throw new UserError("Enter a valid Singapore phone number (8 digits), or leave it blank.");
    customerHash = hmacHex(`phone:${norm}`); // never stored in plain text
  }
  let customerCount = 0;
  if (customerHash) {
    const [{ c }] = await tx`select count(*)::int as c from app.promotion_redemptions where promotion_id = ${p.id} and status = 'confirmed' and customer_ref_hash = ${customerHash}`;
    customerCount = c as number;
  }
  const evaluation: Evaluation = evaluatePromotion({
    status: p.status as string, startsAt: p.starts_at as Date, endsAt: p.ends_at as Date,
    discountType: p.discount_type as "percentage" | "fixed_amount" | "free_item",
    discountValue: toCentsOrNull(p.discount_value as string | null), maxDiscount: toCentsOrNull(p.max_discount as string | null),
    minSpend: toCentsOrNull(p.min_spend as string | null), allOutlets: p.all_outlets as boolean, outletIds: outlets.map((o) => o.outlet_id as string),
    totalLimit: p.total_redemption_limit as number | null, perCustomerLimit: p.per_customer_limit as number | null, firstTimeOnly: p.first_time_only as boolean,
  }, {
    now: new Date(), outletId: input.outletId, orderAmount: input.orderAmount,
    eligibleAmount: p.all_items ? input.orderAmount : (input.eligibleAmount ?? 0),
    freeItemPrice: p.free_item_price ? toCents(p.free_item_price as string) : null,
    redeemedCount: n as number, customerKnown: customerHash !== null, customerRedeemedCount: customerCount,
  });
  let ref: string | null = null;
  if (confirm && evaluation.eligible) {
    const [r] = await tx`
      insert into app.promotion_redemptions (promotion_id, outlet_id, customer_ref_hash, order_amount, discount_amount, transaction_id, redeemed_by)
      values (${p.id}, ${input.outletId}, ${customerHash}, ${fromCents(input.orderAmount)}, ${fromCents(evaluation.discount)}, ${input.transactionId}, ${userId})
      returning redemption_ref`;
    ref = r.redemption_ref as string;
  }
  return { promotion: { id: p.id as string, name: p.name as string, code, allItems: p.all_items as boolean }, evaluation, ref };
}
