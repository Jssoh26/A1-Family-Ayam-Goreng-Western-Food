import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/site/LegalPage";
import { contentFor, englishFields } from "@/lib/localize";
import { around, fmt } from "@/i18n/messages";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.legal.noticesMetaTitle, description: t.legal.noticesMetaDescription, path: "/notices", locale });
}

export default async function NoticesPage({ params }: LangProps) {
  const { t, locale, href } = i18nFor(await pageLocale(params));
  const l = t.legal;
  // Edited in the admin panel; each is shown in English until its translation is published.
  const [n, english] = await Promise.all([contentFor("notices", locale), englishFields("notices", locale)]);
  const dbLang = (field: string) => (english.has(field) ? "en-SG" : undefined);
  const [before, after] = around(l.cookiesBody, "privacy");
  const sections: LegalSection[] = [
    { id: "allergens", title: l.allergensHeading, body: <p lang={dbLang("allergen")}>{n?.allergen}</p> },
    { id: "halal", title: l.halalHeading, body: <p lang={dbLang("halal")}>{n?.halal}</p> },
    { id: "pricing", title: l.pricingHeading, body: <p lang={dbLang("pricing")}>{n?.pricing}</p> },
    { id: "photos", title: l.photoHeading, body: <p lang={dbLang("photography")}>{n?.photography}</p> },
    { id: "cookies", title: l.cookiesHeading, body: <p>{before}<Link href={href("/privacy#choices")}>{t.consent.privacy}</Link>{after}</p> },
    { id: "third-parties", title: l.thirdHeading, body: <p>{l.thirdBody}</p> },
    { id: "copyright", title: l.copyrightHeading, body: <p>{fmt(l.copyright, { year: new Date().getFullYear() })}</p> },
  ];
  return <LegalPage title={l.noticesTitle} updated="2026-12-25" sections={sections} />;
}
