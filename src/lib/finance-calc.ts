// Pure financial calculations (no I/O) — unit tested in tests/unit/finance.test.ts.
//
// Definitions (see docs/ADMIN_GUIDE.md):
//   Revenue        = completed sales (after discounts) − tax collected + signed adjustments (refunds are negative)
//   COGS           = item_cost method: Σ line unit-cost snapshots + adjustment cost amounts
//                    purchases method: Σ direct-cost expenses (ingredients, raw materials, packaging)
//   Gross profit   = Revenue − COGS
//   Operating exp. = Σ expenses in 'operating' categories (capital purchases excluded)
//   Net profit     = Gross profit − Operating expenses
//   Margin         = Profit ÷ Revenue × 100
// If any sale in the period lacks a cost, COGS-derived figures are null and
// flagged "Incomplete data" instead of being silently understated.
import { percent, type Cents } from "./money";

export type CogsMethod = "item_cost" | "purchases";

export interface FinanceInputs {
  txnCount: number;
  salesAfterDiscounts: Cents; // Σ total_amount of completed sales
  discounts: Cents;
  taxCollected: Cents;
  adjustmentsRevenue: Cents;  // signed
  adjustmentsCost: Cents;     // signed
  refundsCount: number;
  knownLineCost: Cents;       // Σ line_cost where known
  salesMissingCost: number;   // completed sales with cost_complete = false
  directCostExpenses: Cents;
  operatingExpenses: Cents;
  capitalExpenses: Cents;
  cogsMethod: CogsMethod;
}

export interface FinanceSummary {
  revenue: Cents;
  grossSales: Cents;
  discounts: Cents;
  taxCollected: Cents;
  adjustments: Cents;
  refundsCount: number;
  txnCount: number;
  averageTransaction: Cents | null;
  cogs: Cents | null;
  cogsPartial: Cents;
  cogsComplete: boolean;
  grossProfit: Cents | null;
  grossMargin: number | null;
  operatingExpenses: Cents;
  directCostPurchases: Cents;   // shown separately under item_cost to avoid double counting
  capitalExpenses: Cents;
  netProfit: Cents | null;
  netMargin: number | null;
  warnings: string[];
  hasData: boolean;
}

export function computeFinancials(i: FinanceInputs): FinanceSummary {
  const warnings: string[] = [];
  const revenue = i.salesAfterDiscounts - i.taxCollected + i.adjustmentsRevenue;
  let cogsPartial: Cents;
  let cogsComplete: boolean;
  if (i.cogsMethod === "item_cost") {
    cogsPartial = i.knownLineCost + i.adjustmentsCost;
    cogsComplete = i.salesMissingCost === 0;
    if (!cogsComplete) {
      warnings.push(`${i.salesMissingCost} sale(s) have items without a recorded cost — gross and net profit cannot be calculated accurately.`);
    }
  } else {
    cogsPartial = i.directCostExpenses + i.adjustmentsCost;
    cogsComplete = true;
    warnings.push("COGS is based on direct-cost purchases recorded in this period (purchases basis); stock on hand is not accounted for.");
  }
  const cogs = cogsComplete ? cogsPartial : null;
  const grossProfit = cogs === null ? null : revenue - cogs;
  const opex = i.operatingExpenses;
  const netProfit = grossProfit === null ? null : grossProfit - opex;
  if (i.cogsMethod === "item_cost" && i.directCostExpenses > 0) {
    warnings.push("Ingredient/packaging purchases are listed separately and are not added to COGS (COGS comes from item costs), to avoid double counting.");
  }
  if (revenue < 0) warnings.push("Adjustments exceed sales in this period.");
  return {
    revenue,
    grossSales: i.salesAfterDiscounts,
    discounts: i.discounts,
    taxCollected: i.taxCollected,
    adjustments: i.adjustmentsRevenue,
    refundsCount: i.refundsCount,
    txnCount: i.txnCount,
    averageTransaction: i.txnCount > 0 ? Math.round(i.salesAfterDiscounts / i.txnCount) : null,
    cogs,
    cogsPartial,
    cogsComplete,
    grossProfit,
    grossMargin: grossProfit === null ? null : percent(grossProfit, revenue),
    operatingExpenses: opex,
    directCostPurchases: i.directCostExpenses,
    capitalExpenses: i.capitalExpenses,
    netProfit,
    netMargin: netProfit === null ? null : percent(netProfit, revenue),
    warnings,
    hasData: i.txnCount > 0 || i.operatingExpenses > 0 || i.directCostExpenses > 0 || i.adjustmentsRevenue !== 0,
  };
}

/** % change vs previous period; null when the previous value is zero/absent. */
export function changePct(current: Cents | null, previous: Cents | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}
