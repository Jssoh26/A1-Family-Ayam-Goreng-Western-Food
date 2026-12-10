import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions, paymentOptions } from "@/lib/admin-query";
import { categoryOptions, supplierOptions } from "@/lib/expense-options";
import { sgDateString } from "@/lib/periods";
import { createExpenseAction } from "../actions";

export const metadata = { title: "Add expense" };

export default async function NewExpense() {
  const s = await requirePage("expenses.create");
  const [cats, sups, outlets, pays] = await Promise.all([categoryOptions(), supplierOptions(), outletOptions(), paymentOptions()]);
  return (
    <>
      <PageHeader title="Add expense" back={{ href: "/admin/expenses", label: "Expenses" }}
        description="For receipts you'd like the AI to read, use Receipts & AI import instead." />
      <Panel>
        <ActionForm action={createExpenseAction} submitLabel="Save expense">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" name="date" type="date" required defaultValue={sgDateString(new Date())} max={sgDateString(new Date())} />
            <Select label="Category" name="category_id" required options={cats} placeholder="Choose…" />
            <Field label="Description" name="description" required minLength={2} maxLength={300} className="sm:col-span-2" placeholder="e.g. Chicken wings 10kg" />
            <Field label="Amount paid $" name="amount" required inputMode="decimal" placeholder="0.00" />
            <Field label="GST included $" name="tax" inputMode="decimal" defaultValue="0.00" hint="Only if the supplier charged GST" />
            <Select label="Supplier" name="supplier_id" options={sups} placeholder="None / not listed" />
            <Select label="Outlet" name="outlet_id" options={outlets.map((o) => ({ value: o.id, label: o.name }))} placeholder="Shared / all outlets" />
            <Select label="Paid by" name="payment_method_id" options={pays} placeholder="Not recorded" />
            <Field label="Invoice / receipt no." name="reference_no" maxLength={80} />
            <TextArea label="Notes" name="notes" maxLength={1000} rows={2} className="sm:col-span-2" />
            {s.permissions.has("documents.upload") && (
              <Field label="Attach receipt (optional)" name="receipt" type="file" accept="application/pdf,image/jpeg,image/png" className="sm:col-span-2"
                hint="PDF, JPG or PNG. Stored privately; only staff with permission can view it." />
            )}
            <Checkbox label="Record anyway if it looks like a duplicate" name="allow_duplicate" className="sm:col-span-2" />
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
