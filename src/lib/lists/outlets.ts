import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const OUTLET_SORTS = ["name", "status", "order"] as const;
const STATUSES = ["pending_verification", "active", "inactive", "archived", "all"];

export function outletFilters(sql: Sql, sp: SP) {
  const st = listState(sp, OUTLET_SORTS);
  const status = STATUSES.includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const like = likePattern(st.q);
  const where = sql`
    (case when ${status}::text is null then o.status <> 'archived' when ${status}::text = 'all' then true else o.status = ${status}::text end)
    and (${st.q} = '' or o.name ilike ${like} or o.coffeeshop_name ilike ${like} or o.address_line ilike ${like} or o.postal_code ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "name" ? sql`o.name ${dir}` : st.sort === "status" ? sql`o.status ${dir}, o.name` : sql`o.display_order, o.name`;
  return { ...st, status, where, order };
}
