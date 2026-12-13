import Link from "next/link";
import { LegalPage } from "@/components/site/LegalPage";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.legal.termsTitle, description: t.legal.termsMetaDescription, path: "/terms", locale });
}

// Draft for legal review before production use. Kept in English on every
// language version until a reviewed legal translation exists.
export default async function TermsPage({ params }: LangProps) {
  const { t, href } = i18nFor(await pageLocale(params));
  const info = await getPublicBusinessInfo();
  return (
    <LegalPage title={t.legal.termsTitle} updated="2026-12-13" englishOnly>
      <p>These terms apply to your use of this website, operated by {info.name}{info.uen ? ` (UEN ${info.uen})` : ""}. By using the website you agree to them.</p>
      <h2>Using this website</h2>
      <p>This website provides information about our food, outlets and promotions. You agree not to misuse it — for example, by attempting to gain unauthorised access, interfering with its operation, or submitting false or abusive content.</p>
      <h2>Accuracy of information</h2>
      <p>We try to keep menu items, prices, opening hours and outlet details accurate and up to date, but information may occasionally be incomplete or change before the website is updated. Where there is a difference, the information at the stall prevails.</p>
      <h2>Menu, prices and availability</h2>
      <ul>
        <li>Prices are in Singapore dollars and may change without notice.</li>
        <li>Dishes are subject to availability and may differ between outlets.</li>
        <li>Photos show our dishes, but servings and presentation may vary. Anything marked as an illustration is not a photograph of our food.</li>
        <li>This website does not take orders or payments.</li>
      </ul>
      <h2>Promotions and vouchers</h2>
      <p>Each promotion is subject to the conditions shown with it (validity period, participating outlets, eligible items, minimum spend, limits and whether it can be combined). Vouchers must be validated by our staff before payment, are not transferable and have no cash value. We may correct or cancel a redemption made in error, and may end a promotion early where reasonably necessary (for example, suspected misuse).</p>
      <h2>Allergens and dietary needs</h2>
      <p>Please read our <Link href={href("/notices")}>allergen notice</Link> and speak to our staff before ordering if you have an allergy or dietary requirement.</p>
      <h2>Intellectual property</h2>
      <p>The A1 Family name, chick logo, photographs and website content belong to us or our licensors. You may share links to our pages, but you may not copy or use our logo or content commercially without permission.</p>
      <h2>Third-party links and services</h2>
      <p>Links to third-party sites and services (such as Google Maps, OneMap, Instagram, Facebook, GrabFood and press articles) are provided for convenience. We are not responsible for their content, availability or privacy practices.</p>
      <h2>Website availability</h2>
      <p>We aim to keep the website available, but it may be interrupted for maintenance or reasons beyond our control.</p>
      <h2>Limitation of liability</h2>
      <p>To the extent permitted by law, we are not liable for loss arising from your use of, or inability to use, this website, or from reliance on information on it. Nothing in these terms excludes liability that cannot be excluded under Singapore law, or affects your statutory rights as a consumer.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of Singapore, and the Singapore courts have non-exclusive jurisdiction.</p>
      <h2>Contact</h2>
      <p>Questions about these terms? Reach us via our <Link href={href("/contact")}>Contact page</Link>.</p>
    </LegalPage>
  );
}
