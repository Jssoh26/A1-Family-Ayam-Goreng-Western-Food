import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const USER_SORTS = ["name", "role", "last_login"] as const;

export function userFilters(sql: Sql, sp: SP) {
  const st = listState(sp, USER_SORTS);
  const role = ["admin", "staff", "user"].includes(one(sp, "role") ?? "") ? one(sp, "role")! : null;
  const status = ["active", "disabled", "pending"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const like = likePattern(st.q);
  const where = sql`(${role}::text is null or u.role_id = ${role}::text) and (${status}::text is null or u.status = ${status}::text)
                    and (${st.q} = '' or u.full_name ilike ${like} or u.email ilike ${like})`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "name" ? sql`u.full_name ${dir}` : st.sort === "role" ? sql`u.role_id ${dir}, u.full_name`
    : st.sort === "last_login" ? sql`u.last_login_at ${dir} nulls last` : sql`u.status, u.role_id, u.full_name`;
  return { ...st, where, order };
}
