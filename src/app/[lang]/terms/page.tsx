import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/site/LegalPage";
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
  const contact = <Link href={href("/contact")}>Contact page</Link>;

  const sections: LegalSection[] = [
    { id: "using", title: "Using this website", body: <>
      <p>This website provides information about our food, outlets and promotions. You are welcome to read it, share links to it and write to us. Please do not misuse it. In particular, you agree not to:</p>
      <ul>
        <li>try to get into parts of the website, accounts or data that are not meant for you;</li>
        <li>overload it, interfere with how it works, or copy it in bulk with automated tools;</li>
        <li>send us false, abusive or unlawful content, or pretend to be someone else.</li>
      </ul>
    </> },
    { id: "accuracy", title: "Accuracy of information", body: <p>We try to keep menu items, prices, opening hours and outlet details accurate and up to date, but information may occasionally be incomplete or change before the website is updated. Where there is a difference, the information at the stall prevails.</p> },
    { id: "menu", title: "Menu, prices and availability", body: (
      <ul>
        <li>Prices are in Singapore dollars and may change without notice.</li>
        <li>Dishes are subject to availability and may differ between outlets.</li>
        <li>Photos show our dishes, but servings and presentation may vary. Anything marked as an illustration, and the cartoon food on our home page, is not a photograph of our food.</li>
      </ul>
    ) },
    { id: "orders", title: "Orders, cancellations and refunds", body: <>
      <p>This website does not take orders or payments, so there is nothing to cancel or refund here. If something is wrong with food from one of our stalls, please tell our staff there, or write to us through our {contact}.</p>
      <p>For an order placed through GrabFood, please use the help section of the Grab app. Grab&rsquo;s own terms apply there.</p>
    </> },
    { id: "promotions", title: "Promotions and vouchers", body: <p>Each promotion is subject to the conditions shown with it (validity period, participating outlets, eligible items, minimum spend, limits and whether it can be combined). Vouchers must be validated by our staff before payment, are not transferable and have no cash value. We may correct or cancel a redemption made in error, and may end a promotion early where reasonably necessary (for example, suspected misuse).</p> },
    { id: "allergens", title: "Allergens and dietary needs", body: <p>Please read our <Link href={href("/notices")}>allergen notice</Link> and speak to our staff before ordering if you have an allergy or dietary requirement.</p> },
    { id: "messages", title: "Messages you send us", body: <p>We use what you send through the contact form to answer you, as our <Link href={href("/privacy")}>Privacy Policy</Link> explains. Please leave out other people&rsquo;s personal details unless they have agreed to it.</p> },
    { id: "property", title: "Names, logos and content", body: <p>The A1 Family name, chick logo, photographs and website content belong to us or our licensors. You may share links to our pages, but you may not copy or use our logo or content commercially without permission. Names and logos of other companies belong to them.</p> },
    { id: "third-parties", title: "Third-party links and services", body: <p>Links to third-party sites and services (such as Google Maps, OneMap, Instagram, Facebook, GrabFood and press articles) are provided for convenience. We are not responsible for their content, availability or privacy practices.</p> },
    { id: "availability", title: "Website availability", body: <p>We aim to keep the website available, but it may be interrupted for maintenance or reasons beyond our control.</p> },
    { id: "liability", title: "Limitation of liability", body: <p>To the extent permitted by law, we are not liable for loss arising from your use of, or inability to use, this website, or from reliance on information on it. Nothing in these terms excludes liability that cannot be excluded under Singapore law, or affects your statutory rights as a consumer.</p> },
    { id: "law", title: "Governing law", body: <p>These terms are governed by the laws of Singapore, and the Singapore courts have non-exclusive jurisdiction.</p> },
    { id: "changes", title: "Changes to these terms", body: <p>We may update these terms when the website changes. The date at the top shows the latest version.</p> },
    { id: "contact", title: "Contact", body: <p>Questions about these terms? Reach us via our {contact}.</p> },
  ];

  return (
    <LegalPage title={t.legal.termsTitle} updated="2026-12-25" englishOnly sections={sections}>
      <p>These terms apply to your use of this website, operated by {info.name}{info.uen ? ` (UEN ${info.uen})` : ""}. By using the website you agree to them.</p>
    </LegalPage>
  );
}
