import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

/**
 * Filters for small reference lists (categories, suppliers): a name search and an
 * active/hidden filter. `alias` is the table alias used in the query.
 */
export function simpleFilters(sql: Sql, sp: SP, alias: string) {
  const st = listState(sp, ["name"]);
  const state = ["active", "hidden"].includes(one(sp, "state") ?? "") ? one(sp, "state")! : null;
  const like = likePattern(st.q);
  const t = sql(alias);
  const where = sql`(${state}::text is null or ${t}.is_active = (${state} = 'active'))
    and (${st.q} = '' or ${t}.name ilike ${like})`;
  return { ...st, state, where };
}
