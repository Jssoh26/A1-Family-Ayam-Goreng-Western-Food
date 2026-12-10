import "server-only";
import { db } from "./db";

export async function promoFormOptions() {
  const [outlets, items, cats] = await Promise.all([
    db()`select id, name from app.outlets where status <> 'archived' order by display_order`,
    db()`select id, name from app.menu_items where status <> 'archived' order by name`,
    db()`select id, name from app.menu_categories order by display_order`,
  ]);
  const o = (r: Record<string, unknown>) => ({ value: r.id as string, label: r.name as string });
  return { outlets: outlets.map(o), items: items.map(o), categories: cats.map(o) };
}
