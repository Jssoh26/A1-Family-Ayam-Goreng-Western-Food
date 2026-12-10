import "server-only";
import { db } from "./db";
import type { MenuOption } from "@/components/admin/SaleForm";

/** Menu items for internal pickers (includes drafts; excludes archived). */
export async function menuOptions(): Promise<MenuOption[]> {
  const rows = await db()`
    select m.id, m.name, m.price::text as price, c.name as category
      from app.menu_items m join app.menu_categories c on c.id = m.category_id
     where m.status <> 'archived' order by c.display_order, m.display_order, m.name`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, price: r.price as string | null, category: r.category as string }));
}
