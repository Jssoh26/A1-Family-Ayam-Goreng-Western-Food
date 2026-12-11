import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const DOCUMENT_STATUSES = ["uploaded", "processing", "needs_review", "approved", "rejected", "failed"];
export const DOCUMENT_SORTS = ["uploaded", "status"] as const;

export function documentFilters(sql: Sql, sp: SP) {
  const st = listState(sp, DOCUMENT_SORTS);
  const status = DOCUMENT_STATUSES.includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const like = likePattern(st.q);
  const where = sql`d.deleted_at is null and (${status}::text is null or d.status = ${status}::text)
    and (${st.q} = '' or d.doc_no ilike ${like} or d.original_filename ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "status" ? sql`d.status ${dir}, d.created_at desc` : sql`d.created_at ${st.sort === "uploaded" ? dir : sql`desc`}`;
  return { ...st, status, where, order };
}
