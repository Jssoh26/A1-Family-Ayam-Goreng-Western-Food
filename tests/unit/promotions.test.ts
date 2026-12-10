import { describe, expect, it } from "vitest";
import { evaluatePromotion, generatePromoCode, normalizeSgPhone, type PromoRules, type RedemptionContext } from "@/lib/promotions-calc";

const now = new Date("2026-12-10T04:00:00Z");
const promo: PromoRules = {
  status: "active", startsAt: new Date("2026-12-01T00:00:00Z"), endsAt: new Date("2026-12-31T00:00:00Z"),
  discountType: "percentage", discountValue: 1000, maxDiscount: null, minSpend: null, allOutlets: true, outletIds: [],
  totalLimit: null, perCustomerLimit: null, firstTimeOnly: false,
};
const ctx: RedemptionContext = {
  now, outletId: "o1", orderAmount: 2_000, eligibleAmount: 2_000, freeItemPrice: null, redeemedCount: 0, customerKnown: false, customerRedeemedCount: 0,
};

describe("evaluatePromotion", () => {
  it("10% off", () => expect(evaluatePromotion(promo, ctx)).toEqual({ eligible: true, discount: 200, reasons: [] }));
  it("percentage rounds down to the cent", () => expect(evaluatePromotion({ ...promo, discountValue: 1250 }, { ...ctx, eligibleAmount: 999, orderAmount: 999 }).discount).toBe(124));
  it("respects max discount", () => expect(evaluatePromotion({ ...promo, maxDiscount: 150 }, ctx).discount).toBe(150));
  it("fixed amount never exceeds the eligible amount", () => {
    expect(evaluatePromotion({ ...promo, discountType: "fixed_amount", discountValue: 5_000 }, ctx).discount).toBe(2_000);
  });
  it("free item uses the item's price; refuses when unpriced", () => {
    expect(evaluatePromotion({ ...promo, discountType: "free_item", discountValue: null }, { ...ctx, freeItemPrice: 350 }).discount).toBe(350);
    expect(evaluatePromotion({ ...promo, discountType: "free_item", discountValue: null }, ctx).eligible).toBe(false);
  });
  it.each<[string, Partial<PromoRules>, Partial<RedemptionContext>, RegExp]>([
    ["paused", { status: "paused" }, {}, /paused/],
    ["not started", {}, { now: new Date("2026-11-30T00:00:00Z") }, /not started/],
    ["expired", {}, { now: new Date("2026-12-31T00:00:00Z") }, /expired/],
    ["wrong outlet", { allOutlets: false, outletIds: ["o2"] }, {}, /outlet/],
    ["limit reached", { totalLimit: 5 }, { redeemedCount: 5 }, /limit reached/],
    ["min spend", { minSpend: 3_000 }, {}, /Minimum spend/],
    ["per-customer needs phone", { perCustomerLimit: 1 }, {}, /phone/],
    ["per-customer used", { perCustomerLimit: 1 }, { customerKnown: true, customerRedeemedCount: 1 }, /maximum/],
    ["first-time only", { firstTimeOnly: true }, { customerKnown: true, customerRedeemedCount: 1 }, /first/],
    ["eligible > order", {}, { eligibleAmount: 3_000 }, /Invalid order/],
  ])("ineligible: %s → no discount", (_n, p, c, reason) => {
    const r = evaluatePromotion({ ...promo, ...p }, { ...ctx, ...c });
    expect(r.eligible).toBe(false);
    expect(r.discount).toBe(0);
    expect(r.reasons.join(" ")).toMatch(reason);
  });
});

describe("codes and phones", () => {
  it("codes are unambiguous and prefixed", () => {
    const codes = new Set(Array.from({ length: 500 }, () => generatePromoCode(10)));
    expect(codes.size).toBe(500);
    for (const c of codes) expect(c).toMatch(/^A1[A-HJ-NP-Z2-9]{8}$/);
  });
  it("normalises SG numbers", () => {
    expect(normalizeSgPhone("+65 9123 4567")).toBe("91234567");
    expect(normalizeSgPhone("6123-4567")).toBe("61234567");
    expect(normalizeSgPhone("12345678")).toBeNull();
    expect(normalizeSgPhone("9123")).toBeNull();
  });
});
