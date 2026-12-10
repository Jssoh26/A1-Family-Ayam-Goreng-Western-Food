import { describe, expect, it } from "vitest";
import { changePct, computeFinancials, type FinanceInputs } from "@/lib/finance-calc";

const base: FinanceInputs = {
  txnCount: 4, salesAfterDiscounts: 10_000, discounts: 500, taxCollected: 0, adjustmentsRevenue: 0, adjustmentsCost: 0,
  refundsCount: 0, knownLineCost: 4_000, salesMissingCost: 0, directCostExpenses: 0, operatingExpenses: 3_000,
  capitalExpenses: 0, cogsMethod: "item_cost",
};

describe("computeFinancials — definitions from the brief", () => {
  it("Revenue, Gross = Revenue − COGS, Net = Gross − Opex, margins = profit / revenue × 100", () => {
    const r = computeFinancials(base);
    expect(r.revenue).toBe(10_000);
    expect(r.cogs).toBe(4_000);
    expect(r.grossProfit).toBe(6_000);
    expect(r.netProfit).toBe(3_000);
    expect(r.grossMargin).toBe(60);
    expect(r.netMargin).toBe(30);
    expect(r.averageTransaction).toBe(2_500);
    expect(r.warnings).toHaveLength(0);
  });

  it("revenue excludes tax collected", () => {
    const r = computeFinancials({ ...base, taxCollected: 826 });
    expect(r.revenue).toBe(10_000 - 826);
  });

  it("refunds/adjustments are signed and reduce revenue", () => {
    const r = computeFinancials({ ...base, adjustmentsRevenue: -1_000, refundsCount: 1 });
    expect(r.revenue).toBe(9_000);
    expect(r.refundsCount).toBe(1);
  });

  it("missing item costs → COGS/profit are null (Incomplete data), never understated", () => {
    const r = computeFinancials({ ...base, salesMissingCost: 2 });
    expect(r.cogs).toBeNull();
    expect(r.grossProfit).toBeNull();
    expect(r.netProfit).toBeNull();
    expect(r.grossMargin).toBeNull();
    expect(r.cogsPartial).toBe(4_000);
    expect(r.warnings.join(" ")).toMatch(/2 sale\(s\)/);
  });

  it("item-cost method does not add ingredient purchases to COGS (no double counting)", () => {
    const r = computeFinancials({ ...base, directCostExpenses: 2_500 });
    expect(r.cogs).toBe(4_000);
    expect(r.netProfit).toBe(3_000);
    expect(r.directCostPurchases).toBe(2_500);
    expect(r.warnings.join(" ")).toMatch(/double counting/);
  });

  it("purchases method uses direct-cost expenses as COGS and ignores line costs", () => {
    const r = computeFinancials({ ...base, cogsMethod: "purchases", directCostExpenses: 2_500, salesMissingCost: 3 });
    expect(r.cogs).toBe(2_500);
    expect(r.grossProfit).toBe(7_500);
    expect(r.cogsComplete).toBe(true);
  });

  it("capital purchases are excluded from net profit", () => {
    const r = computeFinancials({ ...base, capitalExpenses: 50_000 });
    expect(r.netProfit).toBe(3_000);
  });

  it("zero revenue gives null margins rather than dividing by zero", () => {
    const r = computeFinancials({ ...base, txnCount: 0, salesAfterDiscounts: 0, knownLineCost: 0 });
    expect(r.grossMargin).toBeNull();
    expect(r.averageTransaction).toBeNull();
    expect(r.hasData).toBe(true); // opex recorded
    expect(computeFinancials({ ...base, txnCount: 0, salesAfterDiscounts: 0, knownLineCost: 0, operatingExpenses: 0 }).hasData).toBe(false);
  });
});

describe("changePct", () => {
  it("computes % change and refuses to divide by zero", () => {
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(50, 100)).toBe(-50);
    expect(changePct(100, 0)).toBeNull();
    expect(changePct(null, 100)).toBeNull();
    expect(changePct(-50, -100)).toBe(50);
  });
});
