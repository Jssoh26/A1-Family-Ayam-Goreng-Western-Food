import "server-only";
import type { Sql } from "../db";
import { isUuid, one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const MENU_SORTS = ["name", "category", "price", "updated"] as const;

/** Filters shared by the menu list page and its bulk actions ("all matching"). */
export function menuFilters(sql: Sql, sp: SP) {
  const st = listState(sp, MENU_SORTS);
  const status = ["draft", "published", "archived", "all"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const category = isUuid(one(sp, "category")) ? one(sp, "category")! : null;
  const flag = ["unavailable", "featured", "verify", "no_photo"].includes(one(sp, "flag") ?? "") ? one(sp, "flag")! : null;
  const like = likePattern(st.q);
  const where = sql`
    (case when ${status}::text is null then m.status <> 'archived' when ${status}::text = 'all' then true else m.status = ${status}::text end)
    and (${category}::uuid is null or m.category_id = ${category}::uuid)
    and (${st.q} = '' or m.name ilike ${like} or m.name_zh ilike ${like} or m.slug ilike ${like})
    and (${flag}::text is null
         or (${flag} = 'unavailable' and not m.is_available) or (${flag} = 'featured' and m.is_featured)
         or (${flag} = 'verify' and m.needs_verification)
         or (${flag} = 'no_photo' and not exists (select 1 from app.menu_item_images i where i.menu_item_id = m.id)))`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "name" ? sql`m.name ${dir}`
    : st.sort === "category" ? sql`c.name ${dir}, m.name`
    : st.sort === "price" ? sql`m.price ${dir} nulls last, m.name`
    : st.sort === "updated" ? sql`m.updated_at ${dir}`
    : sql`c.display_order, m.display_order, m.name`;
  return { ...st, status, category, flag, where, order };
}
