"use client";
import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { LANG_TAG } from "@/i18n/config";
import { button, cx } from "../ui/styles";
import { getConsent, setConsent, subscribeConsent, type Consent } from "./analytics";
import { CheckIcon } from "./Icons";

const onServer = () => null; // the server cannot know the answer; "nothing is counted" is true until there is one

/**
 * Shows what the visitor answered about anonymous statistics and lets them change it, as easily as they gave it (Privacy Policy, "Your
 * choices"). The same answer as the notice on the first visit, not a second setting. It speaks the page's language inside the
 * English-only policy.
 */
export function AnalyticsChoice() {
  const { t, locale } = useI18n();
  const answer = useSyncExternalStore(subscribeConsent, getConsent, onServer);
  const option = (value: Consent, label: string) => (
    <button type="button" aria-pressed={answer === value} onClick={() => setConsent(value)}
      className={cx(button("outline", "sm"), answer === value && "bg-charcoal text-cream")}>
      {answer === value && <CheckIcon />}{label}
    </button>
  );
  return (
    <div role="group" aria-label={t.consent.label} lang={LANG_TAG[locale]} className="rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <p role="status" className="font-semibold">{t.consent.now[answer ?? "none"]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {option("granted", t.consent.allow)}
        {option("denied", t.consent.deny)}
      </div>
    </div>
  );
}
