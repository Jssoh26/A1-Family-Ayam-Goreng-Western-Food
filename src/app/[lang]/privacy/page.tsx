import Link from "next/link";
import { LegalPage } from "@/components/site/LegalPage";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.legal.privacyTitle, description: t.legal.privacyMetaDescription, path: "/privacy", locale });
}

// NOTE: This policy describes what the application actually does. Have it
// reviewed by a qualified adviser before relying on it. Update it whenever
// data handling changes (see docs/SECURITY.md). The policy itself is kept in
// English on every language version (a legal translation needs review); the
// page says so on translated pages.
export default async function PrivacyPage({ params }: LangProps) {
  const { t, href } = i18nFor(await pageLocale(params));
  const info = await getPublicBusinessInfo();
  const contact = info.email ?? "the contact form on our Contact page";
  return (
    <LegalPage title={t.legal.privacyTitle} updated="2026-12-13" englishOnly>
      <p>
        {info.name}{info.uen ? ` (UEN ${info.uen})` : ""} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) respects your privacy. This policy explains how we
        handle personal data collected through this website, in line with Singapore&apos;s Personal Data Protection Act 2012 (PDPA).
      </p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Enquiries:</strong> when you use our contact form — your name, email address, optional phone number, the topic, optional outlet and your message, plus the time you gave consent.</li>
        <li><strong>Anonymous usage statistics (only if you allow it):</strong> pages viewed, menu items and categories clicked (we also keep a separate count of how often each dish page is opened, which decides the &ldquo;Most Popular Dishes&rdquo; on the home page; repeat opens within 30 minutes are not counted), menu search terms, promotion and outlet clicks, device type (mobile/tablet/desktop) and the referring website&apos;s domain. These are linked to a random identifier stored in your browser tab for that visit only. We do not use cookies for this, and we do not collect your name, email or precise location.</li>
        <li><strong>Language choice:</strong> if you pick a language other than English, a small cookie named <code>a1_locale</code> stores that choice (for example &ldquo;zh&rdquo;) for up to a year so the site opens in that language next time. It holds nothing else and is not used for analytics. Switching back to English removes it.</li>
        <li><strong>Security logs:</strong> to protect the website, we keep a pseudonymised (keyed-hash) form of IP addresses for rate-limiting the contact form.</li>
        <li><strong>Voucher redemption:</strong> if a promotion is limited per customer, staff may ask for your mobile number at the stall. We store only a keyed hash of the number (not the number itself) to check how many times a voucher has been used.</li>
      </ul>
      <h2>Why we use it</h2>
      <ul>
        <li>To reply to your enquiry and keep a record of our correspondence.</li>
        <li>To understand which dishes and pages customers are interested in, so we can improve our menu and website. Website clicks are not treated as purchases.</li>
        <li>To prevent spam, abuse and fraud, and to keep the website secure.</li>
      </ul>
      <p>We do not sell your personal data and we do not use it for marketing unless you separately agree.</p>
      <h2>Consent and withdrawal</h2>
      <p>
        You can decline analytics in the banner shown on your first visit. To change your choice later, clear this site&apos;s stored data in your
        browser. You may withdraw consent for us to use your enquiry data by contacting us; we will stop using it except where retention is
        required by law.
      </p>
      <h2>Where your data is stored</h2>
      <p>
        Data is stored in a managed PostgreSQL database and private file storage provided by our hosting service providers (see below). Access
        is restricted to authorised staff using individual, password- and (for administrators) two-factor-protected accounts. Administrative
        actions are logged.
      </p>
      <h2>Third-party service providers</h2>
      <ul>
        <li>Website and database hosting providers (for example Supabase and our web host), which may process data outside Singapore under their own data protection commitments.</li>
        <li>OneMap (Singapore Land Authority), which supplies the map pictures on our Outlets pages. Your browser loads them directly from OneMap, so OneMap receives your IP address, as with any website you visit.</li>
        <li>Google Maps, when you tap &ldquo;Get directions&rdquo; — Google&apos;s privacy policy applies to its services.</li>
        <li>Instagram (Meta), whose official post viewer we show on our home page. Instagram may receive your IP address and set its own cookies when the viewer loads or when you play a post in it. Videos we play directly on our site are loaded from Instagram&apos;s servers. Instagram&apos;s privacy policy applies.</li>
        <li>Instagram and Facebook, if you follow links to our social pages, and GrabFood, if you tap &ldquo;Order on GrabFood&rdquo;: orders placed there are handled by Grab under its own privacy policy, and we do not receive your payment details.</li>
        <li>An email delivery provider, if used to notify us of new enquiries.</li>
        <li>Cloudflare Turnstile, if enabled, to check that contact-form submissions come from a person.</li>
      </ul>
      <h2>Retention</h2>
      <ul>
        <li>Enquiries: kept for up to 2 years after we last respond, then deleted, unless needed for an ongoing matter.</li>
        <li>Anonymous analytics events: kept for up to 25 months. Dish-open counts are kept as totals; the scrambled visit identifier attached to them is removed after 25 months.</li>
        <li>Security and audit logs: kept as long as needed for security and legal purposes.</li>
      </ul>
      <h2>Access and correction</h2>
      <p>
        You may ask for access to, or correction of, personal data we hold about you. Contact us via {info.email ? <a href={`mailto:${info.email}`}>{info.email}</a> : <Link href={href("/contact")}>our Contact page</Link>}. We may need to verify your identity and will respond within a reasonable time as required by the PDPA.
      </p>
      <h2>Protection</h2>
      <p>
        We use reasonable security arrangements, including encrypted connections (HTTPS), hashed passwords, least-privilege database access
        and audit logging. No method of transmission or storage is completely secure, and we cannot guarantee absolute security.
      </p>
      <h2>Contact for privacy matters</h2>
      <p>For privacy questions or requests, please contact us via {contact}.</p>
      <h2>Changes</h2>
      <p>We may update this policy. The &ldquo;last updated&rdquo; date above shows when it last changed.</p>
    </LegalPage>
  );
}
