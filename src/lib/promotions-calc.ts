// Pure promotion eligibility & discount rules (unit tested). The server
// re-runs these inside a locked transaction when redeeming.
import type { Cents } from "./money";

export interface PromoRules {
  status: string;
  startsAt: Date;
  endsAt: Date;
  discountType: "percentage" | "fixed_amount" | "free_item";
  discountValue: Cents | null;       // percentage stored as e.g. 1000 = 10.00%
  maxDiscount: Cents | null;
  minSpend: Cents | null;
  allOutlets: boolean;
  outletIds: string[];
  totalLimit: number | null;
  perCustomerLimit: number | null;
  firstTimeOnly: boolean;
}

export interface RedemptionContext {
  now: Date;
  outletId: string;
  orderAmount: Cents;          // whole bill
  eligibleAmount: Cents;       // portion spent on eligible items (= orderAmount when all items)
  freeItemPrice: Cents | null; // for free_item promotions
  redeemedCount: number;       // confirmed redemptions so far
  customerKnown: boolean;
  customerRedeemedCount: number;
}

export interface Evaluation { eligible: boolean; discount: Cents; reasons: string[] }

export function evaluatePromotion(p: PromoRules, c: RedemptionContext): Evaluation {
  const reasons: string[] = [];
  if (p.status !== "active") reasons.push(`Promotion is ${p.status}.`);
  if (c.now < p.startsAt) reasons.push("Promotion has not started yet.");
  if (c.now >= p.endsAt) reasons.push("Promotion has expired.");
  if (!p.allOutlets && !p.outletIds.includes(c.outletId)) reasons.push("Not valid at this outlet.");
  if (p.totalLimit !== null && c.redeemedCount >= p.totalLimit) reasons.push("Redemption limit reached.");
  if ((p.perCustomerLimit !== null || p.firstTimeOnly) && !c.customerKnown) {
    reasons.push("This promotion needs the customer's phone number to check their redemption limit.");
  }
  if (c.customerKnown && p.perCustomerLimit !== null && c.customerRedeemedCount >= p.perCustomerLimit) {
    reasons.push("Customer has already used this promotion the maximum number of times.");
  }
  if (c.customerKnown && p.firstTimeOnly && c.customerRedeemedCount > 0) reasons.push("Only valid for a customer's first redemption.");
  if (c.orderAmount < 0 || c.eligibleAmount < 0 || c.eligibleAmount > c.orderAmount) reasons.push("Invalid order amount.");
  if (p.minSpend !== null && c.orderAmount < p.minSpend) reasons.push(`Minimum spend of $${(p.minSpend / 100).toFixed(2)} not met.`);
  if (c.eligibleAmount === 0 && p.discountType !== "free_item") reasons.push("No eligible items in this order.");

  let discount = 0;
  if (p.discountType === "percentage" && p.discountValue !== null) {
    discount = Math.floor((c.eligibleAmount * p.discountValue) / 10000);
  } else if (p.discountType === "fixed_amount" && p.discountValue !== null) {
    discount = Math.min(p.discountValue, c.eligibleAmount);
  } else if (p.discountType === "free_item") {
    if (c.freeItemPrice === null) reasons.push("The free item has no price set.");
    else discount = c.freeItemPrice;
  }
  if (p.maxDiscount !== null) discount = Math.min(discount, p.maxDiscount);
  discount = Math.max(0, discount);
  return { eligible: reasons.length === 0, discount: reasons.length === 0 ? discount : 0, reasons };
}

/** Random, unambiguous voucher code (no 0/O/1/I). */
export function generatePromoCode(length = 8, prefix = "A1"): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const randomLen = Math.max(4, length - prefix.length); // total length = max(length, prefix + 4)
  const bytes = new Uint8Array(randomLen);
  crypto.getRandomValues(bytes);
  let out = prefix;
  for (const b of bytes) out += alphabet[b % alphabet.length]; // 256 % 32 === 0 → unbiased
  return out;
}

/** Normalises a Singapore phone number for hashing (digits only, strips +65). */
export function normalizeSgPhone(raw: string): string | null {
  const d = raw.replace(/\D/g, "").replace(/^65(?=\d{8}$)/, "");
  return /^[3689]\d{7}$/.test(d) ? d : null;
}
