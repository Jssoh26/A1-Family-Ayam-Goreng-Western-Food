import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { DEFAULT_LOCALE, INTL_LOCALE, LOCALE_HEADER, isLocale, localePath, type Locale } from "./config";
import { getMessages, type Messages } from "./messages";

export interface I18n {
  locale: Locale;
  t: Messages;
  /** Locale-aware internal link: href("/menu") → "/zh/menu" on Chinese pages. */
  href: (path: string) => string;
  /** Locale for Intl formatting, e.g. "zh-SG". */
  intl: string;
}

export function i18nFor(locale: Locale): I18n {
  return { locale, t: getMessages(locale), href: (p) => localePath(locale, p), intl: INTL_LOCALE[locale] };
}

/** The current page's language, as set by the proxy for this request (English if unset). */
export const getI18n = cache(async (): Promise<I18n> => {
  const v = (await headers()).get(LOCALE_HEADER);
  return i18nFor(isLocale(v) ? v : DEFAULT_LOCALE);
});

/** The language of a page under app/[lang]: its `lang` route segment, English if it isn't one we serve. */
export async function pageLocale(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}

/** Shared by every app/[lang] page. */
export type LangProps = { params: Promise<{ lang: string }> };
