import type { Metadata } from "next";
import { DEFAULT_LOCALE, LANG_TAG, LOCALES, OG_LOCALE, localePath, type Locale } from "@/i18n/config";

export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** hreflang alternates for one page in every language, plus x-default (English). */
export function languageAlternates(path: string): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(LOCALES.map((l) => [LANG_TAG[l], localePath(l, path)]));
  out["x-default"] = path;
  return out;
}

export function pageMeta(opts: { title: string; description: string; path: string; image?: string; locale?: Locale }): Metadata {
  const locale = opts.locale ?? DEFAULT_LOCALE;
  const url = localePath(locale, opts.path);
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: url, languages: languageAlternates(opts.path) },
    openGraph: {
      title: opts.title, description: opts.description, url, images: [opts.image ?? "/opengraph-image"],
      locale: OG_LOCALE[locale], alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
    },
    twitter: { card: "summary_large_image", title: opts.title, description: opts.description },
  };
}

/** JSON-LD must be serialised safely to prevent </script> injection. */
export function jsonLd(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
