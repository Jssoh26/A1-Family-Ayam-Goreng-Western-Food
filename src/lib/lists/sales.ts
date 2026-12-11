import "server-only";
import type { Sql } from "../db";
import { one, periodFromParams, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const SALE_SORTS = ["date", "total", "no"] as const;

/** Shared by the sales list and its bulk void ("all matching"). */
export function saleFilters(sql: Sql, sp: SP) {
  const st = listState(sp, SALE_SORTS);
  const p = periodFromParams(sp, "this_month");
  const status = ["completed", "voided"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const start = p.period.start ?? new Date("2000-01-01");
  const like = likePattern(st.q);
  const where = sql`
    t.occurred_at >= ${start} and t.occurred_at < ${p.period.end}
    and (${p.outlet}::uuid is null or t.outlet_id = ${p.outlet}::uuid)
    and (${status}::text is null or t.status = ${status}::text)
    and (${st.q} = '' or t.txn_no ilike ${like} or t.reference_no ilike ${like} or t.notes ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "total" ? sql`t.total_amount ${dir}, t.occurred_at desc` : st.sort === "no" ? sql`t.txn_no ${dir}` : sql`t.occurred_at ${st.sort === "date" ? dir : sql`desc`}`;
  return { ...st, ...p, status, where, order };
}
