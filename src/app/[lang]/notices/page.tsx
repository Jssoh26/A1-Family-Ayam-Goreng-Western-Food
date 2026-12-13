import { LegalPage } from "@/components/site/LegalPage";
import { contentFor, englishFields } from "@/lib/localize";
import { fmt } from "@/i18n/messages";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.legal.noticesMetaTitle, description: t.legal.noticesMetaDescription, path: "/notices", locale });
}

export default async function NoticesPage({ params }: LangProps) {
  const { t, locale } = i18nFor(await pageLocale(params));
  const l = t.legal;
  // Edited in the admin panel; each is shown in English until its translation is published.
  const [n, english] = await Promise.all([contentFor("notices", locale), englishFields("notices", locale)]);
  const dbLang = (field: string) => (english.has(field) ? "en-SG" : undefined);
  return (
    <LegalPage title={l.noticesTitle} updated="2026-12-13">
      <h2>{l.allergensHeading}</h2>
      <p lang={dbLang("allergen")}>{n?.allergen}</p>
      <h2>{l.halalHeading}</h2>
      <p lang={dbLang("halal")}>{n?.halal}</p>
      <h2>{l.pricingHeading}</h2>
      <p lang={dbLang("pricing")}>{n?.pricing}</p>
      <h2>{l.photoHeading}</h2>
      <p lang={dbLang("photography")}>{n?.photography}</p>
      <h2>{l.cookiesHeading}</h2>
      <p>{l.cookiesBody}</p>
      <h2>{l.thirdHeading}</h2>
      <p>{l.thirdBody}</p>
      <h2>{l.copyrightHeading}</h2>
      <p>{fmt(l.copyright, { year: new Date().getFullYear() })}</p>
    </LegalPage>
  );
}
