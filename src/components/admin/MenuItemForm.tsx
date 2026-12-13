import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/action-result";
import { toSgLocalInput } from "@/lib/format";

type Row = Record<string, unknown>;

export function MenuItemForm({ action, item, categories, isNew }: {
  action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>; item?: Row; categories: { value: string; label: string }[]; isNew?: boolean;
}) {
  const v = (k: string) => (item?.[k] ?? "") as string;
  return (
    <ActionForm action={action} submitLabel={isNew ? "Create item" : "Save changes"}
      confirm={isNew ? undefined : "Save these changes? If the item is published they appear on the website immediately. Past sales are not affected."}>
      {item && <input type="hidden" name="id" value={v("id")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={120} defaultValue={v("name")} />
        <Field label="Chinese name" name="name_zh" maxLength={120} defaultValue={v("name_zh")} />
        <Select label="Category" name="category_id" required options={categories} defaultValue={v("category_id")} placeholder="Choose…" />
        <Field label="URL slug" name="slug" maxLength={96} pattern="[a-z0-9-]{2,96}" defaultValue={v("slug")} hint={isNew ? "Leave blank to generate from the name" : "Changing this changes the item's web address"} />
        <TextArea label="Description" name="description" maxLength={1000} rows={3} defaultValue={v("description")} className="sm:col-span-2"
          hint="Describe only what's true of the dish. Don't claim halal or health benefits unless verified." />
        <Field label="Price $" name="price" inputMode="decimal" defaultValue={v("price")} hint="Leave blank if not confirmed — the site shows “Ask at stall”" />
        <Field label="Promo price $" name="promo_price" inputMode="decimal" defaultValue={v("promo_price")} hint="Must be lower than the price" />
        <Field label="Promo starts (SG)" name="promo_starts_at" type="datetime-local" defaultValue={toSgLocalInput(item?.promo_starts_at as Date | null)} />
        <Field label="Promo ends (SG)" name="promo_ends_at" type="datetime-local" defaultValue={toSgLocalInput(item?.promo_ends_at as Date | null)} />
        {!isNew && <Field label="Reason for price change" name="change_reason" maxLength={200} className="sm:col-span-2" hint="Required only if you change the price or promo price — kept in price history" />}
        <Select label="Status" name="status" defaultValue={v("status") || "draft"} options={[
          { value: "draft", label: "Draft (hidden from website)" }, { value: "published", label: "Published (on website)" }, { value: "archived", label: "Archived" },
        ]} />
        <Field label="Display order" name="display_order" type="number" min={0} max={9999} defaultValue={String(item?.display_order ?? 0)} />
        <Field label="Tags" name="tags" maxLength={200} defaultValue={((item?.tags as string[]) ?? []).join(", ")} hint="Comma separated, e.g. spicy, signature" />
        <Field label="Dietary / allergen notes" name="dietary_notes" maxLength={500} defaultValue={v("dietary_notes")} />
        <TextArea label="Source / review note (internal)" name="source_note" maxLength={600} rows={2} defaultValue={v("source_note")} className="sm:col-span-2"
          hint="Where the details came from and what still needs checking. Never shown on the website." />
        <Checkbox label="Available today" name="is_available" defaultChecked={item ? Boolean(item.is_available) : true} hint="Untick to show “Sold out / unavailable”" />
        <Checkbox label="Chef's Pick" name="is_featured" defaultChecked={Boolean(item?.is_featured)}
          hint="Labelled “Chef’s Pick” on the website. You choose these by hand; they don’t affect the click-based ranking, and only fill empty places in the homepage’s most popular dishes until enough visits are recorded." />
        <Checkbox label="Needs owner verification" name="needs_verification" defaultChecked={item ? Boolean(item.needs_verification) : true} hint="Internal flag: details not yet confirmed by the owner" />
      </div>
    </ActionForm>
  );
}
