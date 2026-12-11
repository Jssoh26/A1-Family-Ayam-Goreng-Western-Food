import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/action-result";
import { sgDateString } from "@/lib/periods";

type Opt = { value: string; label: string };

export function ExpenseCreateForm({ action, categories, suppliers, outlets, payments, canAttach }: {
  action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  categories: Opt[]; suppliers: Opt[]; outlets: Opt[]; payments: Opt[]; canAttach: boolean;
}) {
  const today = sgDateString(new Date());
  return (
    <ActionForm action={action} submitLabel="Save expense">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" name="date" type="date" required defaultValue={today} max={today} />
        <Select label="Category" name="category_id" required options={categories} placeholder="Choose…" />
        <Field label="Description" name="description" required minLength={2} maxLength={300} className="sm:col-span-2" placeholder="e.g. Chicken wings 10kg" />
        <Field label="Amount paid $" name="amount" required inputMode="decimal" placeholder="0.00" />
        <Field label="GST included $" name="tax" inputMode="decimal" defaultValue="0.00" hint="Only if the supplier charged GST" />
        <Select label="Supplier" name="supplier_id" options={suppliers} placeholder="None / not listed" />
        <Select label="Outlet" name="outlet_id" options={outlets} placeholder="Shared / all outlets" />
        <Select label="Paid by" name="payment_method_id" options={payments} placeholder="Not recorded" />
        <Field label="Invoice / receipt no." name="reference_no" maxLength={80} />
        <TextArea label="Notes" name="notes" maxLength={1000} rows={2} className="sm:col-span-2" />
        {canAttach && (
          <Field label="Attach receipt (optional)" name="receipt" type="file" accept="application/pdf,image/jpeg,image/png" className="sm:col-span-2"
            hint="PDF, JPG or PNG. Stored privately; only staff with permission can view it." />
        )}
        <Checkbox label="Record anyway if it looks like a duplicate" name="allow_duplicate" className="sm:col-span-2" />
      </div>
    </ActionForm>
  );
}
