import "server-only";
import type { Sql } from "../db";
import { isUuid, one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const REVIEW_SORTS = ["date", "rating", "added"] as const;

export function reviewFilters(sql: Sql, sp: SP) {
  const st = listState(sp, REVIEW_SORTS);
  const source = ["google", "facebook", "instagram", "direct_testimonial"].includes(one(sp, "source") ?? "") ? one(sp, "source")! : null;
  const outlet = isUuid(one(sp, "outlet")) ? one(sp, "outlet")! : null;
  const rating = ["1", "2", "3", "4", "5"].includes(one(sp, "rating") ?? "") ? Number(one(sp, "rating")) : null;
  const state = ["published", "hidden", "unverified"].includes(one(sp, "state") ?? "") ? one(sp, "state")! : null;
  const like = likePattern(st.q);
  const where = sql`
    (${source}::text is null or r.source = ${source}::text)
    and (${outlet}::uuid is null or r.outlet_id = ${outlet}::uuid)
    and (${rating}::int is null or r.rating >= ${rating}::int)
    and (${state}::text is null or (${state} = 'published' and r.is_published) or (${state} = 'hidden' and not r.is_published) or (${state} = 'unverified' and not r.is_verified))
    and (${st.q} = '' or r.content ilike ${like} or r.reviewer_name ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "date" ? sql`r.review_date ${dir} nulls last, r.created_at desc`
    : st.sort === "rating" ? sql`r.rating ${dir} nulls last, r.created_at desc`
    : st.sort === "added" ? sql`r.created_at ${dir}` : sql`r.created_at desc`;
  return { ...st, where, order };
}
