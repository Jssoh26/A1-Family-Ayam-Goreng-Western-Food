"use client";
import { createContext, useContext, useEffect, useMemo } from "react";
import { DEFAULT_LOCALE, INTL_LOCALE, LANG_TAG, localePath, type Locale } from "./config";
import type { ClientMessages } from "./messages";

interface Ctx { locale: Locale; t: ClientMessages; href: (path: string) => string; intl: string }
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: ClientMessages; children: React.ReactNode }) {
  const value = useMemo<Ctx>(() => ({ locale, t: messages, href: (p) => localePath(locale, p), intl: INTL_LOCALE[locale] }), [locale, messages]);
  // <html lang> is rendered by the root layout on first load; keep it right after
  // switching language without a full reload.
  useEffect(() => { document.documentElement.lang = LANG_TAG[locale]; }, [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18nContext);
  if (!c) throw new Error("useI18n must be used inside <I18nProvider> (public pages only).");
  return c;
}

/** Locale outside the provider (e.g. shared components); English by default. */
export const useLocaleOrDefault = (): Locale => useContext(I18nContext)?.locale ?? DEFAULT_LOCALE;
