import "server-only";
import { db } from "./db";
import { computeFinancials, type CogsMethod, type FinanceSummary } from "./finance-calc";
import { toCents } from "./money";
import type { Granularity } from "./periods";
import { getSetting } from "./settings";

interface Range { start: Date | null; end: Date }
const EPOCH = new Date("2000-01-01T00:00:00Z");

export async function cogsMethod(): Promise<CogsMethod> {
  return (await getSetting<CogsMethod>("finance.cogs_method")) === "purchases" ? "purchases" : "item_cost";
}

export async function financeSummary(range: Range, outletId: string | null): Promise<FinanceSummary> {
  const sql = db();
  const start = range.start ?? EPOCH;
  const [s] = await sql`
    select count(*)::int as txn_count,
           coalesce(sum(total_amount), 0)::text as sales,
           coalesce(sum(discount_total), 0)::text as discounts,
           coalesce(sum(tax_total), 0)::text as tax,
           coalesce(sum(total_cost), 0)::text as known_cost,
           count(*) filter (where not cost_complete)::int as missing_cost
      from app.sales_transactions
     where status = 'completed' and occurred_at >= ${start} and occurred_at < ${range.end}
       and (${outletId}::uuid is null or outlet_id = ${outletId}::uuid)`;
  const [a] = await sql`
    select coalesce(sum(revenue_amount), 0)::text as rev, coalesce(sum(cost_amount), 0)::text as cost,
           count(*) filter (where kind = 'refund')::int as refunds
      from app.financial_adjustments
     where occurred_at >= ${start} and occurred_at < ${range.end}
       and (${outletId}::uuid is null or outlet_id = ${outletId}::uuid)`;
  const [e] = await sql`
    select coalesce(sum(e.amount) filter (where c.kind = 'direct_cost'), 0)::text as direct,
           coalesce(sum(e.amount) filter (where c.kind = 'operating'), 0)::text as operating,
           coalesce(sum(e.amount) filter (where c.kind = 'capital'), 0)::text as capital
      from app.expenses e join app.expense_categories c on c.id = e.category_id
     where e.status = 'recorded' and e.occurred_at >= ${start} and e.occurred_at < ${range.end}
       and (${outletId}::uuid is null or e.outlet_id = ${outletId}::uuid)`;
  return computeFinancials({
    txnCount: s.txn_count as number,
    salesAfterDiscounts: toCents(s.sales as string),
    discounts: toCents(s.discounts as string),
    taxCollected: toCents(s.tax as string),
    adjustmentsRevenue: toCents(a.rev as string),
    adjustmentsCost: toCents(a.cost as string),
    refundsCount: a.refunds as number,
    knownLineCost: toCents(s.known_cost as string),
    salesMissingCost: s.missing_cost as number,
    directCostExpenses: toCents(e.direct as string),
    operatingExpenses: toCents(e.operating as string),
    capitalExpenses: toCents(e.capital as string),
    cogsMethod: await cogsMethod(),
  });
}

export interface TrendPoint { bucket: string; revenue: number; cost: number | null; expenses: number; txns: number }

/** Revenue / cost / expense series bucketed in Singapore time. Values in cents. */
export async function financeTrend(range: Range, outletId: string | null, g: Granularity): Promise<TrendPoint[]> {
  const sql = db();
  const start = range.start ?? (await firstActivity()) ?? range.end;
  const unit = g; // day | week | month | year — whitelisted by the Granularity type
  const rows = await sql`
    with buckets as (
      select generate_series(
               date_trunc(${unit}, ${start}::timestamptz at time zone 'Asia/Singapore'),
               date_trunc(${unit}, (${range.end}::timestamptz - interval '1 second') at time zone 'Asia/Singapore'),
               ('1 ' || ${unit})::interval) as b
    ), s as (
      select date_trunc(${unit}, occurred_at at time zone 'Asia/Singapore') as b,
             sum(total_amount - tax_total) as revenue, sum(total_cost) as cost,
             bool_and(cost_complete) as cost_ok, count(*) as txns
        from app.sales_transactions
       where status = 'completed' and occurred_at >= ${start} and occurred_at < ${range.end}
         and (${outletId}::uuid is null or outlet_id = ${outletId}::uuid)
       group by 1
    ), adj as (
      select date_trunc(${unit}, occurred_at at time zone 'Asia/Singapore') as b, sum(revenue_amount) as rev
        from app.financial_adjustments
       where occurred_at >= ${start} and occurred_at < ${range.end}
         and (${outletId}::uuid is null or outlet_id = ${outletId}::uuid)
       group by 1
    ), ex as (
      select date_trunc(${unit}, e.occurred_at at time zone 'Asia/Singapore') as b, sum(e.amount) as amt
        from app.expenses e join app.expense_categories c on c.id = e.category_id
       where e.status = 'recorded' and c.kind = 'operating' and e.occurred_at >= ${start} and e.occurred_at < ${range.end}
         and (${outletId}::uuid is null or e.outlet_id = ${outletId}::uuid)
       group by 1
    )
    select to_char(buckets.b, 'YYYY-MM-DD') as bucket,
           (coalesce(s.revenue, 0) + coalesce(adj.rev, 0))::text as revenue,
           case when coalesce(s.cost_ok, true) then coalesce(s.cost, 0)::text else null end as cost,
           coalesce(ex.amt, 0)::text as expenses,
           coalesce(s.txns, 0)::int as txns
      from buckets
      left join s on s.b = buckets.b
      left join adj on adj.b = buckets.b
      left join ex on ex.b = buckets.b
     order by buckets.b
     limit 400`;
  return rows.map((r) => ({
    bucket: r.bucket as string,
    revenue: toCents(r.revenue as string),
    cost: r.cost === null ? null : toCents(r.cost as string),
    expenses: toCents(r.expenses as string),
    txns: r.txns as number,
  }));
}

async function firstActivity(): Promise<Date | null> {
  const [r] = await db()`select least((select min(occurred_at) from app.sales_transactions), (select min(occurred_at) from app.expenses)) as t`;
  return (r?.t as Date | null) ?? null;
}

export async function salesByOutlet(range: Range) {
  const start = range.start ?? EPOCH;
  const rows = await db()`
    select o.id, o.name,
           coalesce(sum(t.total_amount - t.tax_total), 0)::text as revenue,
           count(t.id)::int as txns
      from app.outlets o
      left join app.sales_transactions t on t.outlet_id = o.id and t.status = 'completed'
                                       and t.occurred_at >= ${start} and t.occurred_at < ${range.end}
     where o.status <> 'archived'
     group by o.id, o.name, o.display_order
     order by o.display_order`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, revenue: toCents(r.revenue as string), txns: r.txns as number }));
}

export interface ItemPerf { name: string; category: string | null; qty: number; revenue: number; cost: number | null; profit: number | null }

/** Per-item performance from sale-line snapshots (historic prices/costs preserved). */
export async function itemPerformance(range: Range, outletId: string | null, order: "best" | "worst", limit = 10): Promise<ItemPerf[]> {
  const start = range.start ?? EPOCH;
  const rows = await db()`
    select coalesce(m.name, i.item_name) as name, c.name as category,
           sum(i.quantity)::text as qty, sum(i.line_total)::text as revenue,
           case when bool_and(i.line_cost is not null) then sum(i.line_cost)::text end as cost
      from app.sales_transaction_items i
      join app.sales_transactions t on t.id = i.transaction_id
      left join app.menu_items m on m.id = i.menu_item_id
      left join app.menu_categories c on c.id = m.category_id
     where t.status = 'completed' and t.occurred_at >= ${start} and t.occurred_at < ${range.end}
       and (${outletId}::uuid is null or t.outlet_id = ${outletId}::uuid)
     group by 1, 2
     order by sum(i.line_total) ${order === "best" ? db()`desc` : db()`asc`}
     limit ${limit}`;
  return rows.map((r) => {
    const revenue = toCents(r.revenue as string);
    const cost = r.cost === null ? null : toCents(r.cost as string);
    return { name: r.name as string, category: r.category as string | null, qty: Number(r.qty), revenue, cost, profit: cost === null ? null : revenue - cost };
  });
}

export async function categoryPerformance(range: Range, outletId: string | null) {
  const start = range.start ?? EPOCH;
  const rows = await db()`
    select coalesce(c.name, 'Uncategorised') as name, sum(i.line_total)::text as revenue, sum(i.quantity)::text as qty
      from app.sales_transaction_items i
      join app.sales_transactions t on t.id = i.transaction_id
      left join app.menu_items m on m.id = i.menu_item_id
      left join app.menu_categories c on c.id = m.category_id
     where t.status = 'completed' and t.occurred_at >= ${start} and t.occurred_at < ${range.end}
       and (${outletId}::uuid is null or t.outlet_id = ${outletId}::uuid)
     group by 1 order by sum(i.line_total) desc`;
  return rows.map((r) => ({ name: r.name as string, revenue: toCents(r.revenue as string), qty: Number(r.qty) }));
}

export async function paymentBreakdown(range: Range, outletId: string | null) {
  const start = range.start ?? EPOCH;
  const rows = await db()`
    select coalesce(p.name, 'Unspecified') as name, coalesce(p.is_cash, false) as is_cash,
           sum(t.total_amount)::text as amount, count(*)::int as txns
      from app.sales_transactions t left join app.payment_methods p on p.id = t.payment_method_id
     where t.status = 'completed' and t.occurred_at >= ${start} and t.occurred_at < ${range.end}
       and (${outletId}::uuid is null or t.outlet_id = ${outletId}::uuid)
     group by 1, 2 order by 3 desc`;
  return rows.map((r) => ({ name: r.name as string, isCash: r.is_cash as boolean, amount: toCents(r.amount as string), txns: r.txns as number }));
}
