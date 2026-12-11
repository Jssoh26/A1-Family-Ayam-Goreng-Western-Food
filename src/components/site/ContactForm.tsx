"use client";
import Link from "next/link";
import { useActionState, useEffect } from "react";
import { submitEnquiry } from "@/app/(site)/contact/actions";
import { FormMessage, FormPendingContext, SubmitButton, useSubmitKeepingValues } from "../ui/ActionForm";
import { input, label } from "../ui/styles";
import { track } from "./analytics";

export function ContactForm({ token, outlets, turnstileSiteKey }: { token: string; outlets: { id: string; name: string }[]; turnstileSiteKey: string | null }) {
  const [state, action] = useActionState(submitEnquiry, null);
  const { pending, submit } = useSubmitKeepingValues(action);
  useEffect(() => {
    if (state?.ok) track("enquiry_submit");
  }, [state]);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); }}>
      <FormPendingContext.Provider value={pending}>
      <input type="hidden" name="ft" value={token} />
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Leave this empty <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="c-name" className={label}>Name *</label><input id="c-name" name="name" required maxLength={100} autoComplete="name" className={input} /></div>
        <div><label htmlFor="c-email" className={label}>Email *</label><input id="c-email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" className={input} /></div>
        <div><label htmlFor="c-phone" className={label}>Phone (optional)</label><input id="c-phone" name="phone" type="tel" maxLength={30} autoComplete="tel" inputMode="tel" className={input} /></div>
        <div>
          <label htmlFor="c-topic" className={label}>Topic</label>
          <select id="c-topic" name="topic" className={input} defaultValue="general">
            <option value="general">General enquiry</option>
            <option value="feedback">Feedback</option>
            <option value="allergen">Allergens & dietary needs</option>
            <option value="catering">Large orders / catering</option>
            <option value="media">Media</option>
            <option value="other">Other</option>
          </select>
        </div>
        {outlets.length > 1 && (
          <div className="sm:col-span-2">
            <label htmlFor="c-outlet" className={label}>Outlet (optional)</label>
            <select id="c-outlet" name="outletId" className={input} defaultValue="">
              <option value="">Not specific</option>
              {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}
      </div>
      <div><label htmlFor="c-msg" className={label}>Message *</label><textarea id="c-msg" name="message" required minLength={10} maxLength={3000} rows={5} className={input} /></div>
      {turnstileSiteKey && <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-1 size-4 accent-leaf" />
        <span>I agree that A1 Family may use my name, contact details and message to respond to this enquiry, as described in the <Link href="/privacy" className="underline">Privacy Policy</Link>.</span>
      </label>
      <FormMessage state={state} />
      <SubmitButton label="Send message" />
      </FormPendingContext.Provider>
    </form>
  );
}
