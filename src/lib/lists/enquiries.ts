import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const ENQUIRY_SORTS = ["received", "name"] as const;

export function enquiryFilters(sql: Sql, sp: SP) {
  const st = listState(sp, ENQUIRY_SORTS);
  const status = ["new", "in_progress", "closed", "spam"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const like = likePattern(st.q);
  const where = sql`(${status}::text is null or e.status = ${status}::text)
    and (${st.q} = '' or e.name ilike ${like} or e.topic ilike ${like} or e.message ilike ${like} or e.email ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "name" ? sql`e.name ${dir}` : sql`e.created_at ${st.sort === "received" ? dir : sql`desc`}`;
  return { ...st, where, order };
}
