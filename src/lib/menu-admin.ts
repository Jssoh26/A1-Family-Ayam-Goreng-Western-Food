import "server-only";
import { db } from "./db";

export async function menuCategoryOptions() {
  const rows = await db()`select id, name, is_active from app.menu_categories order by display_order, name`;
  return rows.map((r) => ({ value: r.id as string, label: `${r.name}${r.is_active ? "" : " (hidden)"}` }));
}
