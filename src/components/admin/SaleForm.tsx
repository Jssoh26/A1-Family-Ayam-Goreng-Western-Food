"use client";
import { useActionState, useContext, useEffect, useMemo, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { FormMessage, FormPendingContext, FormSuccessContext, SubmitButton, useSubmitKeepingValues } from "@/components/ui/ActionForm";
import { cx, input, label } from "@/components/ui/styles";

export interface MenuOption { id: string; name: string; price: string | null; category: string }
interface Line { key: number; menuItemId: string; name: string; quantity: string; unitPrice: string }

const cents = (v: string) => (/^\d+(\.\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v) * 100) : NaN);
const money = (c: number) => (Number.isFinite(c) ? `$${(c / 100).toFixed(2)}` : "—");

export function SaleForm({ action, menu, outlets, payments, defaults, extra, submitLabel }: {
  action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  menu: MenuOption[]; outlets: { id: string; name: string }[]; payments: { value: string; label: string }[];
  extra?: React.ReactNode; submitLabel?: string;
  defaults: { occurredAt: string; outletId?: string; paymentMethodId?: string; referenceNo?: string; notes?: string; discount?: string; tax?: string; lines?: Omit<Line, "key">[]; correctedFrom?: string };
}) {
  const [state, formAction] = useActionState(action, null);
  const { pending, submit } = useSubmitKeepingValues(formAction);
  const onSuccess = useContext(FormSuccessContext);
  useEffect(() => { if (state?.ok) onSuccess?.(state); }, [state, onSuccess]);
  const [seq, setSeq] = useState(1 + (defaults.lines?.length ?? 0));
  const [lines, setLines] = useState<Line[]>(
    defaults.lines?.length ? defaults.lines.map((l, i) => ({ ...l, key: i })) : [{ key: 0, menuItemId: "", name: "", quantity: "1", unitPrice: "" }],
  );
  const [discount, setDiscount] = useState(defaults.discount ?? "0.00");
  const byId = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const subtotal = lines.reduce((s, l) => s + Math.round(cents(l.unitPrice) * Number(l.quantity || 0)), 0);
  const total = subtotal - cents(discount || "0");

  return (
    <form action={formAction} className="space-y-6" onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); }}>
      <FormPendingContext.Provider value={pending}>
      {onSuccess && <input type="hidden" name="_from" value="list" />}
      {defaults.correctedFrom && <input type="hidden" name="corrected_from" value={defaults.correctedFrom} />}
      <input type="hidden" name="lines" value={JSON.stringify(lines.map((l) => ({ menuItemId: l.menuItemId || null, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice })))} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className={label} htmlFor="outlet">Outlet *</label>
          <select id="outlet" name="outlet_id" required defaultValue={defaults.outletId ?? ""} className={input}>
            <option value="" disabled>Choose…</option>
            {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select></div>
        <div><label className={label} htmlFor="occurred">Date &amp; time (SG) *</label>
          <input id="occurred" type="datetime-local" name="occurred_at" required defaultValue={defaults.occurredAt} className={input} /></div>
        <div><label className={label} htmlFor="pay">Payment method</label>
          <select id="pay" name="payment_method_id" defaultValue={defaults.paymentMethodId ?? ""} className={input}>
            <option value="">Not recorded</option>
            {payments.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select></div>
        <div><label className={label} htmlFor="ref">Receipt / reference no.</label>
          <input id="ref" name="reference_no" maxLength={80} defaultValue={defaults.referenceNo} className={input} /></div>
      </div>

      <fieldset className="rounded-2xl border border-line p-3 sm:p-4">
        <legend className="px-1 text-sm font-semibold">Items sold</legend>
        <div className="space-y-3">
          {lines.map((l, idx) => (
            <div key={l.key} className="grid grid-cols-12 items-end gap-2 border-b border-line/60 pb-3 last:border-0">
              <div className="col-span-12 sm:col-span-5">
                <label className="text-xs font-semibold text-muted" htmlFor={`item-${l.key}`}>Item {idx + 1}</label>
                <select id={`item-${l.key}`} value={l.menuItemId} className={input}
                  onChange={(e) => {
                    const m = byId.get(e.target.value);
                    update(l.key, { menuItemId: e.target.value, name: m?.name ?? l.name, unitPrice: m?.price ?? l.unitPrice });
                  }}>
                  <option value="">Other (type a name)</option>
                  {menu.map((m) => <option key={m.id} value={m.id}>{m.category} · {m.name}{m.price ? ` ($${m.price})` : ""}</option>)}
                </select>
                {!l.menuItemId && (
                  <input aria-label={`Item ${idx + 1} name`} placeholder="Item name" value={l.name} maxLength={120} className={cx(input, "mt-2")}
                    onChange={(e) => update(l.key, { name: e.target.value })} />
                )}
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="text-xs font-semibold text-muted" htmlFor={`qty-${l.key}`}>Qty</label>
                <input id={`qty-${l.key}`} inputMode="decimal" value={l.quantity} className={input} onChange={(e) => update(l.key, { quantity: e.target.value })} />
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="text-xs font-semibold text-muted" htmlFor={`price-${l.key}`}>Unit price $</label>
                <input id={`price-${l.key}`} inputMode="decimal" value={l.unitPrice} placeholder="0.00" className={input} onChange={(e) => update(l.key, { unitPrice: e.target.value })} />
              </div>
              <div className="col-span-9 text-right text-sm tabular-nums sm:col-span-2">{money(Math.round(cents(l.unitPrice) * Number(l.quantity || 0)))}</div>
              <div className="col-span-3 text-right sm:col-span-1">
                <button type="button" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  className="rounded-lg px-2 py-2 text-danger hover:bg-danger/10 disabled:opacity-30" aria-label={`Remove item ${idx + 1}`}>✕</button>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => { setLines((ls) => [...ls, { key: seq, menuItemId: "", name: "", quantity: "1", unitPrice: "" }]); setSeq(seq + 1); }}
          className="mt-3 rounded-full border border-charcoal/30 px-4 py-1.5 text-sm font-semibold hover:bg-cream">+ Add item</button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div><label className={label} htmlFor="disc">Discount $</label>
          <input id="disc" name="discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className={input} /></div>
        <div><label className={label} htmlFor="tax">GST included in total $</label>
          <input id="tax" name="tax" inputMode="decimal" defaultValue={defaults.tax ?? "0.00"} className={input} />
          <p className="mt-1 text-xs text-muted">Leave 0 unless the business is GST-registered.</p></div>
        <div className="rounded-2xl bg-cream p-4 text-sm">
          <p className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{money(subtotal)}</span></p>
          <p className="mt-1 flex justify-between text-base font-bold"><span>Total paid</span><span className="tabular-nums">{money(total)}</span></p>
          <p className="mt-1 text-xs text-muted">Preview only — the server recalculates.</p>
        </div>
      </div>
      <div><label className={label} htmlFor="notes">Notes</label>
        <textarea id="notes" name="notes" maxLength={1000} rows={2} defaultValue={defaults.notes} className={input} /></div>
      {extra}
      <FormMessage state={state} />
      <SubmitButton label={submitLabel ?? (defaults.correctedFrom ? "Save correction (voids the original)" : "Record sale")} />
      </FormPendingContext.Provider>
    </form>
  );
}
