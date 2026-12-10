import "server-only";
import { db } from "./db";

const KIND_LABEL: Record<string, string> = { direct_cost: "Direct cost", operating: "Operating", capital: "Equipment / capital" };
export const kindLabel = (k: string) => KIND_LABEL[k] ?? k;

export async function categoryOptions(activeOnly = true) {
  const rows = await db()`select id, name, kind from app.expense_categories where (not ${activeOnly} or is_active) order by display_order, name`;
  return rows.map((r) => ({ value: r.id as string, label: `${r.name} (${kindLabel(r.kind as string)})` }));
}
export async function supplierOptions() {
  const rows = await db()`select id, name from app.suppliers where is_active order by name`;
  return rows.map((r) => ({ value: r.id as string, label: r.name as string }));
}
