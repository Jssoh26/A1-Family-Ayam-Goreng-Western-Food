import "server-only";
import type { Sql } from "../db";
import { isUuid, one, periodFromParams, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const EXPENSE_SORTS = ["date", "amount", "no"] as const;

/** Shared by the expenses list and its bulk void ("all matching"). */
export function expenseFilters(sql: Sql, sp: SP) {
  const st = listState(sp, EXPENSE_SORTS);
  const p = periodFromParams(sp, "this_month");
  const category = isUuid(one(sp, "category")) ? one(sp, "category")! : null;
  const status = ["recorded", "voided"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const start = p.period.start ?? new Date("2000-01-01");
  const like = likePattern(st.q);
  const where = sql`
    e.occurred_at >= ${start} and e.occurred_at < ${p.period.end}
    and (${p.outlet}::uuid is null or e.outlet_id = ${p.outlet}::uuid)
    and (${category}::uuid is null or e.category_id = ${category}::uuid)
    and (${status}::text is null or e.status = ${status}::text)
    and (${st.q} = '' or e.description ilike ${like} or e.expense_no ilike ${like} or e.reference_no ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "amount" ? sql`e.amount ${dir}, e.occurred_at desc` : st.sort === "no" ? sql`e.expense_no ${dir}`
    : sql`e.occurred_at ${st.sort === "date" ? dir : sql`desc`}, e.created_at desc`;
  return { ...st, ...p, category, status, where, order };
}
