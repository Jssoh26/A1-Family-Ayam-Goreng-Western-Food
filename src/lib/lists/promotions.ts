import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const PROMO_SORTS = ["name", "starts", "ends", "status"] as const;
const STATUSES = ["draft", "active", "paused", "ended", "archived", "all"];

export function promotionFilters(sql: Sql, sp: SP) {
  const st = listState(sp, PROMO_SORTS);
  const status = STATUSES.includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const like = likePattern(st.q);
  const where = sql`
    (case when ${status}::text is null then p.status <> 'archived' when ${status}::text = 'all' then true else p.status = ${status}::text end)
    and (${st.q} = '' or p.name ilike ${like} or p.code ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "name" ? sql`p.name ${dir}` : st.sort === "starts" ? sql`p.starts_at ${dir}`
    : st.sort === "ends" ? sql`p.ends_at ${dir}` : st.sort === "status" ? sql`p.status ${dir}, p.ends_at desc`
    : sql`(p.status = 'active') desc, p.ends_at desc`;
  return { ...st, status, where, order };
}
