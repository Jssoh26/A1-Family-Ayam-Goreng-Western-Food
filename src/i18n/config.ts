// Languages of the public website. English is the default and lives at the
// unprefixed URLs (/menu); the others live under a prefix (/zh/menu).
// Safe to import anywhere (client, server, proxy): no server-only code here.

export const LOCALES = ["en", "zh", "ms", "ta"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Shown in the language selector, each in its own language. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", zh: "中文", ms: "Bahasa Melayu", ta: "தமிழ்" };

/** `<html lang>` and hreflang values. */
export const LANG_TAG: Record<Locale, string> = { en: "en-SG", zh: "zh-SG", ms: "ms-SG", ta: "ta-SG" };
/** Locale for Intl date/number formatting. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-SG", zh: "zh-SG", ms: "ms-SG", ta: "ta-SG" };
export const OG_LOCALE: Record<Locale, string> = { en: "en_SG", zh: "zh_SG", ms: "ms_SG", ta: "ta_SG" };

/**
 * Remembers the language a visitor picked. It holds only the language code
 * (no identifier), is set only when they choose a language, and is not used
 * for analytics.
 */
export const LOCALE_COOKIE = "a1_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Request header the proxy sets so server components can read the page's language. */
export const LOCALE_HEADER = "x-a1-locale";

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** "/menu" in `locale`: unchanged for English, "/zh/menu" otherwise. Leaves external links and anchors alone. */
export function localePath(locale: Locale, path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  if (locale === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${locale}` : path.startsWith("/#") || path.startsWith("/?") ? `/${locale}${path.slice(1)}` : `/${locale}${path}`;
}

/** Splits "/zh/menu?x" into { locale: "zh", path: "/menu?x" }. Unprefixed paths are English. */
export function splitLocale(pathname: string): { locale: Locale; path: string; prefixed: boolean } {
  const m = /^\/(en|zh|ms|ta)(?=\/|$|\?|#)(.*)$/.exec(pathname);
  if (!m) return { locale: DEFAULT_LOCALE, path: pathname || "/", prefixed: false };
  const rest = m[2] || "/";
  return { locale: m[1] as Locale, path: rest.startsWith("/") ? rest : `/${rest}`, prefixed: true };
}
