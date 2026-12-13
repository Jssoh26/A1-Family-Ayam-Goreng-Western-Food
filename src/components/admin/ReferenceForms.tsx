import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/action-result";

type Action = (p: ActionResult | null, fd: FormData) => Promise<ActionResult>;
type Row = Record<string, unknown>;
const v = (r: Row | undefined, k: string) => ((r?.[k] ?? "") as string);

export const EXPENSE_KINDS = [
  { value: "operating", label: "Operating expense" }, { value: "direct_cost", label: "Direct cost (ingredients, packaging)" }, { value: "capital", label: "Equipment / capital" },
];

export function ExpenseCategoryForm({ action, row }: { action: Action; row?: Row }) {
  return (
    <ActionForm action={action} submitLabel={row ? "Save changes" : "Add category"} confirm={row ? "Save changes to this category?" : undefined}>
      {row && <input type="hidden" name="id" value={v(row, "id")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={60} defaultValue={v(row, "name")} />
        <Select label="Type" name="kind" options={EXPENSE_KINDS} defaultValue={v(row, "kind") || "operating"}
          hint={row && Number(row.used) > 0 ? "Locked: expenses already use this category" : undefined} disabled={Boolean(row && Number(row.used) > 0)} />
        {row && Number(row.used) > 0 && <input type="hidden" name="kind" value={v(row, "kind")} />}
        <TextArea label="Description" name="description" maxLength={300} rows={2} defaultValue={v(row, "description")} className="sm:col-span-2" />
        {row && <Checkbox label="Available for new expenses" name="is_active" defaultChecked={Boolean(row.is_active)} />}
      </div>
    </ActionForm>
  );
}

export function SupplierForm({ action, row }: { action: Action; row?: Row }) {
  return (
    <ActionForm action={action} submitLabel={row ? "Save changes" : "Add supplier"} confirm={row ? "Save changes to this supplier?" : undefined}>
      {row && <input type="hidden" name="id" value={v(row, "id")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={120} defaultValue={v(row, "name")} />
        <Field label="Contact person" name="contact" maxLength={120} defaultValue={v(row, "contact")} />
        <Field label="Phone" name="phone" maxLength={40} defaultValue={v(row, "phone")} />
        <Field label="Email" name="email" type="email" maxLength={254} defaultValue={v(row, "email")} />
        <TextArea label="Notes" name="notes" maxLength={500} rows={2} defaultValue={v(row, "notes")} className="sm:col-span-2" />
        {row && <Checkbox label="Active (offered when adding expenses)" name="is_active" defaultChecked={Boolean(row.is_active)} />}
      </div>
    </ActionForm>
  );
}

export function MenuCategoryForm({ action, row }: { action: Action; row?: Row }) {
  return (
    <ActionForm action={action} submitLabel={row ? "Save changes" : "Add category"} confirm={row ? "Save changes? They appear on the public menu straight away." : undefined}>
      {row && <input type="hidden" name="id" value={v(row, "id")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={60} defaultValue={v(row, "name")} />
        <Field label="Chinese name" name="name_zh" maxLength={60} defaultValue={v(row, "name_zh")} />
        <Field label="Description" name="description" maxLength={300} defaultValue={v(row, "description")} className="sm:col-span-2" />
        <Field label="Display order" name="display_order" type="number" min={0} max={999} defaultValue={row ? String(row.display_order) : "50"} hint="Lower numbers appear first" />
        <Checkbox label="Shown on website" name="is_active" defaultChecked={row ? Boolean(row.is_active) : true} className="self-end" />
        <Select label="Kind of food" name="course" defaultValue={v(row, "course") || "main"} options={[
          { value: "main", label: "Main dishes" }, { value: "side", label: "Side dishes" }, { value: "drink", label: "Drinks" }]}
          hint="Popularity is ranked separately for main dishes and side dishes. The homepage's most popular dishes are main dishes." />
        <Checkbox label="List the most-viewed dishes first on the website menu" name="rank_by_popularity" defaultChecked={row ? Boolean(row.rank_by_popularity) : false} className="self-end"
          hint="Dishes with enough visits in the last 30 days move to the top, best first; the rest follow in display order. Nothing is hidden." />
      </div>
    </ActionForm>
  );
}
