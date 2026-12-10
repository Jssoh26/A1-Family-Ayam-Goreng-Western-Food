import { PageHeader, Panel } from "@/components/admin/Page";
import { SaleForm } from "@/components/admin/SaleForm";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, one, outletOptions, paymentOptions, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { toSgLocalInput } from "@/lib/format";
import { menuOptions } from "@/lib/menu-options";
import { createSaleAction } from "../actions";

export const metadata = { title: "Record a sale" };

export default async function NewSalePage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("sales.create");
  const correct = one(await searchParams, "correct");
  const [menu, outlets, payments] = await Promise.all([menuOptions(), outletOptions(), paymentOptions()]);
  let defaults: Parameters<typeof SaleForm>[0]["defaults"] = { occurredAt: toSgLocalInput(new Date()) };
  if (correct && isUuid(correct) && s.permissions.has("sales.adjust")) {
    const [t] = await db()`select * from app.sales_transactions where id = ${correct} and status = 'completed'`;
    if (t) {
      const items = await db()`select menu_item_id, item_name, quantity::text as q, unit_price::text as p from app.sales_transaction_items where transaction_id = ${correct} order by created_at`;
      defaults = {
        correctedFrom: correct, occurredAt: toSgLocalInput(t.occurred_at as Date), outletId: t.outlet_id as string,
        paymentMethodId: (t.payment_method_id as string) ?? undefined, referenceNo: (t.reference_no as string) ?? undefined,
        notes: (t.notes as string) ?? undefined, discount: String(t.discount_total), tax: String(t.tax_total),
        lines: items.map((i) => ({ menuItemId: (i.menu_item_id as string) ?? "", name: i.item_name as string, quantity: String(Number(i.q)), unitPrice: i.p as string })),
      };
    }
  }
  return (
    <>
      <PageHeader title={defaults.correctedFrom ? "Correct a sale" : "Record a sale"} back={{ href: "/admin/sales", label: "Sales" }}
        description={defaults.correctedFrom
          ? "Saving creates a new, corrected sale linked to the original. The original is voided (not deleted) so the history is preserved."
          : "Prices are copied onto the sale when you save, so later menu price changes never alter this record. Item costs come from the menu's current cost."} />
      {outlets.length === 0 ? (
        <Panel><p className="text-sm text-muted">Add an outlet first (Outlets page) — every sale belongs to an outlet.</p></Panel>
      ) : (
        <Panel><SaleForm action={createSaleAction} menu={menu} outlets={outlets} payments={payments} defaults={defaults} /></Panel>
      )}
    </>
  );
}
