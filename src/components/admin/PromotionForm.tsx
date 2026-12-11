"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { input, label } from "@/components/ui/styles";
import type { ActionResult } from "@/lib/action-result";
import { generatePromoCode } from "@/lib/promotions-calc";

type Opt = { value: string; label: string };
export interface PromoDefaults {
  id?: string; name?: string; code?: string; promotion_type?: string; discount_type?: string; discount_value?: string | null; min_spend?: string | null;
  max_discount?: string | null; free_item_id?: string | null; starts_at?: string; ends_at?: string; all_outlets?: boolean; all_items?: boolean;
  outlet_ids?: string[]; item_ids?: string[]; category_ids?: string[]; total_redemption_limit?: number | null; per_customer_limit?: number | null;
  first_time_only?: boolean; stackable?: boolean; is_public?: boolean; public_description?: string | null; internal_description?: string | null; terms?: string | null;
}

function MultiCheck({ name, options, selected, legend }: { name: string; options: Opt[]; selected: string[]; legend: string }) {
  return (
    <fieldset className="rounded-xl border border-line p-3">
      <legend className="px-1 text-xs font-semibold text-muted">{legend}</legend>
      <div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} value={o.value} defaultChecked={selected.includes(o.value)} className="accent-leaf" />{o.label}</label>
        ))}
      </div>
    </fieldset>
  );
}

export function PromotionForm({ action, d, outlets, items, categories }: {
  action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>; d: PromoDefaults; outlets: Opt[]; items: Opt[]; categories: Opt[];
}) {
  const [code, setCode] = useState(d.code ?? "");
  const [discountType, setDiscountType] = useState(d.discount_type ?? "percentage");
  const [allOutlets, setAllOutlets] = useState(d.all_outlets ?? true);
  const [allItems, setAllItems] = useState(d.all_items ?? true);
  return (
    <ActionForm action={action} submitLabel={d.id ? "Save promotion" : "Create as draft"}
      confirm={d.id ? "Save changes to this promotion? If it is active, customers see the new terms immediately." : undefined}>
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Promotion name" name="name" required maxLength={120} defaultValue={d.name} />
        <div>
          <label htmlFor="code" className={label}>Code *</label>
          <div className="flex gap-2">
            <input id="code" name="code" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={24} className={input + " font-mono tracking-wider"} />
            <button type="button" className="shrink-0 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-cream" onClick={() => setCode(generatePromoCode(8))}>Generate</button>
          </div>
          <p className="mt-1 text-xs text-muted">4–24 letters/numbers. Duplicates are rejected.</p>
        </div>
        <Select label="Promotion type (for reporting)" name="promotion_type" defaultValue={d.promotion_type ?? "percentage"} options={[
          { value: "percentage", label: "Percentage discount" }, { value: "fixed_amount", label: "Fixed amount discount" }, { value: "free_item", label: "Free item" },
          { value: "min_spend", label: "Minimum spend" }, { value: "outlet_specific", label: "Outlet-specific" }, { value: "item_specific", label: "Item-specific" }, { value: "limited_time", label: "Limited-time" },
        ]} />
        <Select label="Discount" name="discount_type" value={discountType} onChange={(e) => setDiscountType(e.target.value)} options={[
          { value: "percentage", label: "% off" }, { value: "fixed_amount", label: "$ off" }, { value: "free_item", label: "Free item" },
        ]} />
        {discountType !== "free_item" ? (
          <Field label={discountType === "percentage" ? "Percent off (e.g. 10)" : "Amount off $"} name="discount_value" inputMode="decimal" required defaultValue={d.discount_value ?? ""} />
        ) : (
          <Select label="Free item" name="free_item_id" required options={items} defaultValue={d.free_item_id ?? ""} placeholder="Choose…" />
        )}
        <Field label="Maximum discount $ (optional)" name="max_discount" inputMode="decimal" defaultValue={d.max_discount ?? ""} />
        <Field label="Minimum spend $ (optional)" name="min_spend" inputMode="decimal" defaultValue={d.min_spend ?? ""} />
        <div />
        <Field label="Starts (SG time)" name="starts_at" type="datetime-local" required defaultValue={d.starts_at} />
        <Field label="Ends (SG time)" name="ends_at" type="datetime-local" required defaultValue={d.ends_at} />
        <Field label="Total redemption limit" name="total_limit" type="number" min={1} defaultValue={d.total_redemption_limit ?? ""} hint="Blank = unlimited" />
        <Field label="Limit per customer" name="per_customer_limit" type="number" min={1} defaultValue={d.per_customer_limit ?? ""} hint="Needs the customer's phone at redemption (stored only as a hash)" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Checkbox label="Valid at all outlets" name="all_outlets" checked={allOutlets} onChange={(e) => setAllOutlets(e.target.checked)} />
        <Checkbox label="Valid on all items" name="all_items" checked={allItems} onChange={(e) => setAllItems(e.target.checked)} />
        {!allOutlets && <MultiCheck name="outlet_ids" legend="Valid outlets" options={outlets} selected={d.outlet_ids ?? []} />}
        {!allItems && <MultiCheck name="item_ids" legend="Eligible items" options={items} selected={d.item_ids ?? []} />}
        {!allItems && <MultiCheck name="category_ids" legend="Eligible categories" options={categories} selected={d.category_ids ?? []} />}
        <Checkbox label="First redemption per customer only" name="first_time_only" defaultChecked={d.first_time_only} />
        <Checkbox label="Can be combined with other offers" name="stackable" defaultChecked={d.stackable} />
        <Checkbox label="Show on the public Promotions page" name="is_public" defaultChecked={d.is_public ?? true} hint="Only while active and within its dates" />
      </div>
      <TextArea label="Public description" name="public_description" maxLength={500} rows={2} defaultValue={d.public_description ?? ""} />
      <TextArea label="Terms & conditions (shown publicly)" name="terms" maxLength={3000} rows={4} defaultValue={d.terms ?? ""}
        placeholder={"e.g. Valid for dine-in and takeaway. One code per bill. Not exchangeable for cash. A1 Family reserves the right to amend these terms."} />
      <TextArea label="Internal notes" name="internal_description" maxLength={1000} rows={2} defaultValue={d.internal_description ?? ""} />
    </ActionForm>
  );
}
