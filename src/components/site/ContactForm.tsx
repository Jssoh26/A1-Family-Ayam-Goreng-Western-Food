"use client";
import Link from "next/link";
import { useActionState, useEffect } from "react";
import { submitEnquiry } from "@/app/[lang]/contact/actions";
import { useI18n } from "@/i18n/client";
import { around } from "@/i18n/messages";
import { FormMessage, FormPendingContext, SubmitButton, useSubmitKeepingValues } from "../ui/ActionForm";
import { SuccessCheck } from "../ui/SuccessCheck";
import { input, label } from "../ui/styles";
import { track } from "./analytics";

export function ContactForm({ token, outlets, turnstileSiteKey }: { token: string; outlets: { id: string; name: string }[]; turnstileSiteKey: string | null }) {
  const [state, action] = useActionState(submitEnquiry, null);
  const { t, href, locale } = useI18n();
  const c = t.contact;
  const { pending, submit } = useSubmitKeepingValues(action);
  useEffect(() => {
    if (state?.ok) track("enquiry_submit");
  }, [state]);
  if (state?.ok) return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      <SuccessCheck />
      <FormMessage state={state} />
    </div>
  );
  return (
    <form action={action} className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); }}>
      <FormPendingContext.Provider value={pending}>
      <input type="hidden" name="ft" value={token} />
      <input type="hidden" name="lang" value={locale} />
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>{c.honeypot} <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="c-name" className={label}>{c.name}</label><input id="c-name" name="name" required maxLength={100} autoComplete="name" className={input} /></div>
        <div><label htmlFor="c-email" className={label}>{c.email}</label><input id="c-email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" className={input} /></div>
        <div><label htmlFor="c-phone" className={label}>{c.phone}</label><input id="c-phone" name="phone" type="tel" maxLength={30} autoComplete="tel" inputMode="tel" className={input} /></div>
        <div>
          <label htmlFor="c-topic" className={label}>{c.topic}</label>
          <select id="c-topic" name="topic" className={input} defaultValue="general">
            {(Object.keys(c.topics) as (keyof typeof c.topics)[]).map((k) => <option key={k} value={k}>{c.topics[k]}</option>)}
          </select>
        </div>
        {outlets.length > 1 && (
          <div className="sm:col-span-2">
            <label htmlFor="c-outlet" className={label}>{c.outlet}</label>
            <select id="c-outlet" name="outletId" className={input} defaultValue="">
              <option value="">{c.notSpecific}</option>
              {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}
      </div>
      <div><label htmlFor="c-msg" className={label}>{c.message}</label><textarea id="c-msg" name="message" required minLength={10} maxLength={3000} rows={5} className={input} /></div>
      {turnstileSiteKey && <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />}
      <label className="flex items-start gap-3 text-sm pointer-coarse:py-3">
        <input type="checkbox" name="consent" required className="mt-1 size-4 shrink-0 pointer-coarse:size-5 accent-leaf" />
        <span>{around(c.consent, "privacy")[0]}<Link href={href("/privacy")} className="underline">{c.privacy}</Link>{around(c.consent, "privacy")[1]}</span>
      </label>
      <FormMessage state={state} />
      <SubmitButton label={c.send} pendingLabel={c.sending} />
      </FormPendingContext.Provider>
    </form>
  );
}
