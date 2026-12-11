"use client";
import { useActionState, useContext, useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { FormMessage, FormPendingContext, useSubmitKeepingValues } from "@/components/ui/ActionForm";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { button, input, label } from "@/components/ui/styles";

function Buttons() {
  const pending = useContext(FormPendingContext) ?? false;
  const btn = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-wrap gap-3">
      <button name="mode" value="check" disabled={pending} className={button("outline")}>Check code</button>
      <button ref={btn} name="mode" value="confirm" disabled={pending} className={button("primary")}
        onClick={(e) => {
          e.preventDefault();
          if (btn.current?.form?.reportValidity()) setAsking(true);
        }}>Confirm redemption</button>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)}
        options={{ title: "Record this redemption?", description: "It counts towards the promotion's limits and appears in its report.", confirmLabel: "Record redemption" }}
        onConfirm={() => { setAsking(false); /* requestSubmit does not fire click, so this won't re-open the dialog */ btn.current?.form?.requestSubmit(btn.current); }} />
    </div>
  );
}

export function RedeemForm({ action, outlets }: { action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>; outlets: { id: string; name: string }[] }) {
  const [state, formAction] = useActionState(action, null);
  const { pending, submit } = useSubmitKeepingValues(formAction);
  return (
    <form action={formAction} className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); }}>
      <FormPendingContext.Provider value={pending}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className={label} htmlFor="code">Code *</label>
          <input id="code" name="code" required autoCapitalize="characters" autoComplete="off" className={input + " font-mono text-lg tracking-widest uppercase"} /></div>
        <div><label className={label} htmlFor="outlet">Outlet *</label>
          <select id="outlet" name="outlet_id" required className={input} defaultValue={outlets.length === 1 ? outlets[0].id : ""}>
            <option value="" disabled>Choose…</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select></div>
        <div><label className={label} htmlFor="order">Bill total $ *</label>
          <input id="order" name="order_amount" required inputMode="decimal" className={input} /></div>
        <div><label className={label} htmlFor="elig">Eligible items total $</label>
          <input id="elig" name="eligible_amount" inputMode="decimal" className={input} />
          <p className="mt-1 text-xs text-muted">Only for item-specific promotions.</p></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="phone">Customer phone (only if the promotion has a per-customer limit)</label>
          <input id="phone" name="phone" inputMode="tel" autoComplete="off" className={input} />
          <p className="mt-1 text-xs text-muted">Stored only as a one-way hash to enforce limits; the number itself is not saved.</p></div>
      </div>
      <FormMessage state={state} />
      <Buttons />
      </FormPendingContext.Provider>
    </form>
  );
}
