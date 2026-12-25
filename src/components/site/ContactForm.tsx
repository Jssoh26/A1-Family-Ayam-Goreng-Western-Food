"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { submitEnquiry } from "@/app/[lang]/contact/actions";
import { useI18n } from "@/i18n/client";
import { around } from "@/i18n/messages";
import { CONTACT_FIELDS, formatPhone, isAccepted, isContactField, type ContactField } from "@/lib/contact-fields";
import { FormMessage, FormPendingContext, SubmitButton, useSubmitKeepingValues } from "../ui/ActionForm";
import { SuccessCheck } from "../ui/SuccessCheck";
import { input, label } from "../ui/styles";
import { track } from "./analytics";

type Control = HTMLInputElement | HTMLTextAreaElement;
/** What the form would send for this control. */
const valueOf = (el: Control) => (el.type === "checkbox" ? ((el as HTMLInputElement).checked ? "on" : "") : el.value);

/** Beside the label of a field that is filled in correctly. Decorative: a field that needs another look says so in words. */
const Tick = () => (
  <svg viewBox="0 0 20 20" className="check-pop ml-1.5 inline-block size-4 align-[-0.15em] text-leaf" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
  </svg>
);

/** Replaces the form once the message is sent. It takes the focus the form had, so keyboard and screen-reader users land on the answer. */
function Sent({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <div ref={ref} tabIndex={-1} className="flex flex-col items-center gap-4 py-4 text-center outline-none">{children}</div>;
}

export function ContactForm({ token, outlets, turnstileSiteKey }: { token: string; outlets: { id: string; name: string }[]; turnstileSiteKey: string | null }) {
  const [state, action] = useActionState(submitEnquiry, null);
  const { t, href, locale } = useI18n();
  const c = t.contact;
  const { pending, submit } = useSubmitKeepingValues(action);
  // How each field is doing. A field is judged when the visitor leaves it with something in it, or tries to send; never while they are still
  // typing. One that was wrong is watched from then on and turns right the moment it is.
  // Leaving is judged a moment later: a line that appeared under a field while "Send" is being pressed would push the button away from under
  // the finger, and the press would be lost.
  const [marks, setMarks] = useState<Partial<Record<ContactField, "wrong" | "right">>>({});
  useEffect(() => {
    if (state?.ok) track("enquiry_submit");
  }, [state]);

  const onLeaveField = (e: React.FocusEvent<HTMLFormElement>) => {
    const el = e.target as unknown as Control, name = el.name;
    if (!isContactField(name)) return;
    if (name === "phone") el.value = formatPhone(el.value);
    if ((e.relatedTarget as HTMLElement | null)?.matches("[type=submit]")) return; // sending judges every field itself
    setTimeout(() => {
      if (document.activeElement === el) return;
      const value = valueOf(el);
      if (value.trim()) setMarks((m) => ({ ...m, [name]: isAccepted(name, value) ? "right" : "wrong" }));
      else setMarks((m) => (m[name] === "right" ? { ...m, [name]: undefined } : m)); // emptied again: no tick, and no complaint before sending
    }, 250);
  };
  const onType = (e: React.FormEvent<HTMLFormElement>) => {
    const el = e.target as unknown as Control, name = el.name;
    if (!isContactField(name)) return;
    // Only while adding at the end: correcting a digit in the middle, or deleting, is never interfered with.
    if (name === "phone" && el.selectionStart === el.value.length && !(e.nativeEvent as InputEvent).inputType?.startsWith("delete")) el.value = formatPhone(el.value);
    const accepted = isAccepted(name, valueOf(el));
    if (marks[name] === "wrong" ? accepted : marks[name] === "right" && !accepted) setMarks((m) => ({ ...m, [name]: accepted ? "right" : undefined }));
  };
  const onSend = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const control = (f: ContactField) => form.elements.namedItem(f) as Control;
    const wrong = CONTACT_FIELDS.filter((f) => !isAccepted(f, valueOf(control(f))));
    if (!wrong.length) return submit(form, (e.nativeEvent as SubmitEvent).submitter);
    setMarks((m) => ({ ...m, ...Object.fromEntries(wrong.map((f) => [f, "wrong"])) }));
    control(wrong[0]).focus();
  };
  const told = (f: ContactField) => (marks[f] === "wrong" ? { "aria-invalid": true, "aria-describedby": `c-${f}-hint` } : {});
  const hint = (f: ContactField) => marks[f] === "wrong" && <p id={`c-${f}-hint`} className="msg-in mt-1.5 text-sm font-medium text-danger">{c.hint[f]}</p>;
  const tick = (f: ContactField) => marks[f] === "right" && <Tick />;

  if (state?.ok) return (
    <Sent>
      <SuccessCheck />
      <FormMessage state={state} />
    </Sent>
  );
  return (
    <form action={action} className="space-y-4" noValidate onSubmit={onSend} onBlur={onLeaveField} onInput={onType}>
      <FormPendingContext.Provider value={pending}>
      <input type="hidden" name="ft" value={token} />
      <input type="hidden" name="lang" value={locale} />
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>{c.honeypot} <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="c-name" className={label}>{c.name}{tick("name")}</label><input id="c-name" name="name" required maxLength={100} autoComplete="name" className={input} {...told("name")} />{hint("name")}</div>
        <div><label htmlFor="c-email" className={label}>{c.email}{tick("email")}</label><input id="c-email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" className={input} {...told("email")} />{hint("email")}</div>
        <div><label htmlFor="c-phone" className={label}>{c.phone}{tick("phone")}</label><input id="c-phone" name="phone" type="tel" maxLength={30} autoComplete="tel" inputMode="tel" className={input} {...told("phone")} />{hint("phone")}</div>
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
      <div><label htmlFor="c-message" className={label}>{c.message}{tick("message")}</label><textarea id="c-message" name="message" required minLength={10} maxLength={3000} rows={5} className={input} {...told("message")} />{hint("message")}</div>
      {turnstileSiteKey && <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />}
      <div>
        <label className="flex items-start gap-3 text-sm pointer-coarse:py-3">
          <input type="checkbox" name="consent" required className="mt-1 size-4 shrink-0 pointer-coarse:size-5 accent-leaf" {...told("consent")} />
          <span>{around(c.consent, "privacy")[0]}<Link href={href("/privacy")} className="underline">{c.privacy}</Link>{around(c.consent, "privacy")[1]}</span>
        </label>
        {hint("consent")}
      </div>
      <FormMessage state={state} />
      <SubmitButton label={c.send} pendingLabel={c.sending} />
      </FormPendingContext.Provider>
    </form>
  );
}
