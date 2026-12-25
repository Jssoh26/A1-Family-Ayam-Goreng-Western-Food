import Link from "next/link";
import { AnalyticsChoice } from "@/components/site/AnalyticsChoice";
import { LegalPage, type LegalSection } from "@/components/site/LegalPage";
import { NAV_PIN_COOKIE } from "@/components/admin/nav";
import { LOCALE_COOKIE } from "@/i18n/config";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { sessionCookieName } from "@/lib/auth/session";
import { CONSENT_KEY, OPENED_PREFIX, VISIT_KEY } from "@/lib/browser-storage";
import { MOTION_KEY } from "@/lib/motion-pref";
import { KEEP } from "@/lib/retention";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.legal.privacyTitle, description: t.legal.privacyMetaDescription, path: "/privacy", locale });
}

/** One thing the browser remembers: its plain name, its technical name(s), and what it is for and how long it stays. */
function Stored({ what, names, children }: { what: string; names: string[]; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)]">
      <dt className="font-semibold">{what}<span className="mt-0.5 block font-mono text-xs font-normal break-all text-muted">{names.join(", ")}</span></dt>
      <dd>{children}</dd>
    </div>
  );
}

// NOTE: This policy describes what the application actually does. The periods come from lib/retention.ts and the names from the code that
// uses them; tests/unit/privacy.test.ts checks both. Update the text AND the date whenever data handling changes (docs/PRIVACY_GUIDE.md).
// Have it reviewed by a qualified adviser before relying on it. The policy itself is kept in English on every language version (a legal
// translation needs review); the page says so on translated pages.
export default async function PrivacyPage({ params }: LangProps) {
  const { t, href } = i18nFor(await pageLocale(params));
  const info = await getPublicBusinessInfo();
  const writeToUs = info.email ? <a href={`mailto:${info.email}`}>e-mail {info.email}</a> : <Link href={href("/contact")}>write to us through our Contact page</Link>;

  const sections: LegalSection[] = [
    { id: "collect", title: "What we collect", body: <>
      <ul>
        <li><strong>If you write to us with the contact form:</strong> your name, e-mail address, phone number (if you give one), the topic, the outlet (if you choose one), your message, and the time you agreed to this. We store a scrambled form of your internet (IP) address with it, so that we can stop spam.</li>
        <li><strong>If you allow anonymous statistics:</strong> the pages you open; the dishes, categories, promotions, outlets and links you tap; the words you type into the menu search; whether you use a phone, tablet or computer; and the website that led you here. They are linked to a random number that lives in your browser tab and disappears when you close it. We do not record your name, e-mail address or exact location with them. We also count how often each dish page is opened, to choose the &ldquo;Most Popular Dishes&rdquo; on the home page; opening the same dish again within 30 minutes is not counted.</li>
        <li><strong>If you use a voucher that is limited per customer:</strong> our staff may ask for your mobile number at the stall. We store only a scrambled form of it, to see how often that voucher has been used.</li>
        <li><strong>To keep the website safe:</strong> we count how many messages and statistics arrive from the same scrambled internet address, so that nobody can flood us. If someone tries to sign in to our staff area, we record the e-mail address they typed, their internet address, the time, and whether it worked. Our web host also keeps technical records of visits for its own security.</li>
      </ul>
      <p>&ldquo;Scrambled&rdquo; means that we store a code worked out with a secret key instead of the address or number itself. We can tell when the same one comes back, but the code does not show it.</p>
      <p>Please do not send us NRIC numbers, payment details or other sensitive information. If you tell us about an allergy or a diet, we use it only to answer you.</p>
    </> },
    { id: "use", title: "Why we use it", body: <>
      <ul>
        <li>To answer your enquiry and keep a record of our correspondence.</li>
        <li>To understand which dishes and pages people are interested in, so that we can improve our menu and this website. A click is never treated as a purchase.</li>
        <li>To check the limits on vouchers.</li>
        <li>To prevent spam, abuse and fraud, and to keep the website secure.</li>
      </ul>
      <p>We do not sell personal data. Writing to us does not sign you up for marketing; if we ever want to send you offers, we will ask you separately first.</p>
    </> },
    { id: "choices", title: "Your choices", body: <>
      <p>Anonymous statistics stay off until you allow them, and you can change your answer here whenever you like:</p>
      <AnalyticsChoice />
      <p>Saying no also erases the random number in this browser tab. What was counted before has no name attached, so we cannot pick out yours; it is deleted on the schedule under &ldquo;How long we keep it&rdquo;.</p>
      <p>You can also withdraw your consent to our use of an enquiry: {writeToUs}. We will then stop using it and delete it, unless the law requires us to keep it. If we have not answered you yet, we will no longer be able to.</p>
    </> },
    { id: "cookies", title: "Cookies and what your browser remembers", body: <>
      <p>This website does not use advertising or tracking cookies. It keeps only the following in your own browser, and none of it holds your name or contact details:</p>
      <dl className="divide-y divide-line border-y border-line">
        <Stored what="Your language" names={[LOCALE_COOKIE]}>A cookie, set only if you choose a language other than English, so that the site opens in that language next time. It stays for up to a year. Choosing English removes it.</Stored>
        <Stored what="Your answer about statistics" names={[CONSENT_KEY]}>So that we do not ask you again. It stays until you clear this site&rsquo;s data in your browser.</Stored>
        <Stored what="Motion &amp; 3D" names={[MOTION_KEY]}>Set only if you use the &ldquo;Motion &amp; 3D&rdquo; switch at the bottom of the page, so that your choice stays. It is never sent to us, and it stays until you clear this site&rsquo;s data in your browser.</Stored>
        <Stored what="Statistics, only if you allow them" names={[VISIT_KEY, `${OPENED_PREFIX}…`]}>The random number for this browser tab, and when you last opened a dish in it, so that it is not counted twice. Gone when you close the tab.</Stored>
        <Stored what="Staff area" names={[sessionCookieName(), NAV_PIN_COOKIE]}>Cookies that keep our staff signed in and remember how they arranged their menu. Visitors never get them.</Stored>
      </dl>
      <p>The Instagram post viewer on our home page comes from Instagram, which may set its own cookies when the viewer loads. We cannot read or control those. You can block or delete cookies and stored data in your browser&rsquo;s settings; our website works without them.</p>
    </> },
    { id: "providers", title: "Who else handles it", body: <>
      <p>These companies provide parts of the website, or are reached from it:</p>
      <ul>
        <li><strong>Vercel</strong> hosts the website, and <strong>Supabase</strong> our database and private file storage. What you send us passes through them and is stored there.</li>
        <li><strong>Resend</strong>, if it is switched on, sends us an e-mail when an enquiry has arrived. It says what the topic is, not your name, contact details or message.</li>
        <li><strong>Cloudflare Turnstile</strong>, if it is switched on, checks that the contact form is being used by a person. It receives your internet address to do so.</li>
        <li><strong>OneMap</strong> (Singapore Land Authority) supplies the outlet map on our home page and Outlets page. Your browser loads the map pictures straight from OneMap, so OneMap receives your internet address, as with any website you visit.</li>
        <li><strong>Instagram</strong> (Meta) supplies the post viewer and videos on our home page. Instagram receives your internet address and may set its own cookies when they load.</li>
        <li><strong>Google:</strong> &ldquo;Get directions&rdquo; opens Google Maps. When Google reviews are shown on our site, our server has fetched them, so reading them here tells Google nothing about you.</li>
        <li><strong>Instagram, Facebook and GrabFood links</strong> lead to those services. Orders on GrabFood are handled by Grab under its own privacy policy, and we do not receive your payment details.</li>
        <li><strong>Anthropic</strong>, whose AI service Claude can help us with our own paperwork: reading purchase receipts and menus, and drafting translations of this website. Your enquiries and visits are not sent to it.</li>
      </ul>
      <p>Each of these companies has its own privacy policy. Apart from them, we give personal data to nobody unless the law requires it.</p>
    </> },
    { id: "outside-singapore", title: "Outside Singapore", body: <>
      <p>Some of these companies may store or process data outside Singapore, under their own data protection terms.</p>
      <p>The website is meant for customers of our stalls in Singapore. If you read it from another country, your data is handled in the way described here.</p>
    </> },
    { id: "retention", title: "How long we keep it", body: <>
      <ul>
        <li><strong>Enquiries</strong>, with the scrambled internet address: deleted automatically {KEEP.enquiryYears} years after we last updated them, or after they arrived if there was no update.</li>
        <li><strong>Anonymous statistics:</strong> deleted after {KEEP.statisticsMonths} months. How often a dish was opened is kept as a total; the scrambled visit number beside it is removed after {KEEP.statisticsMonths} months.</li>
        <li><strong>Scrambled phone numbers for vouchers:</strong> removed {KEEP.voucherMonths} months after the promotion has ended.</li>
        <li><strong>Scrambled internet addresses used against flooding:</strong> deleted within {KEEP.requestDays + 1} days.</li>
        <li><strong>Staff sign-in records and the log of what staff did:</strong> kept as long as we need them for security and legal purposes.</li>
      </ul>
    </> },
    { id: "protection", title: "How we protect it", body: <>
      <p>We use reasonable security arrangements: encrypted connections (HTTPS); a personal account for each member of staff, with a second sign-in step for administrators; access only to what someone&rsquo;s role needs; passwords that are never stored in readable form; and a log of who opened an enquiry and who changed what. No website is completely secure, and we cannot promise that nothing will ever go wrong.</p>
      <p>If a data breach is likely to cause you significant harm, we will inform you and the Personal Data Protection Commission as the PDPA requires.</p>
    </> },
    { id: "rights", title: "Seeing, correcting or deleting your data", body: <>
      <p>You can ask us what personal data we hold about you and how we have used it, ask us to correct it, or ask us to delete your enquiry. To do so, {writeToUs}. We may first need to check that the request really comes from you.</p>
      <p>We aim to answer within 30 days. If we need longer, we will tell you within those 30 days when you can expect our answer.</p>
    </> },
    { id: "children", title: "Children", body: <>
      <p>Everyone is welcome to read this website. If you are under 13, please ask a parent or guardian to write to us for you. If you think that a child has sent us personal data without that, tell us and we will delete it.</p>
    </> },
    { id: "contact", title: "Questions and complaints", body: <>
      <p>To ask about your personal data, or to complain about how we have handled it, {writeToUs}{info.phone ? <> or call {info.phone}</> : null}. Please begin with the words &ldquo;Personal data&rdquo;, so that your message reaches the right person quickly.</p>
      <p>If our answer does not settle the matter, you can turn to Singapore&rsquo;s <a href="https://www.pdpc.gov.sg" rel="noopener">Personal Data Protection Commission</a>.</p>
    </> },
    { id: "changes", title: "Changes to this policy", body: <>
      <p>We update this policy when the website changes, and the date at the top shows the latest version. If we want to use personal data that you have already given us for something new, we will ask you first where the law requires it.</p>
    </> },
  ];

  return (
    <LegalPage title={t.legal.privacyTitle} updated="2026-12-25" englishOnly sections={sections}>
      <p>
        {info.name}{info.uen ? ` (UEN ${info.uen})` : ""} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) runs this website. This policy says what personal data the
        website collects, why, who else handles it, how long we keep it, and what you can ask of us. It is also our data protection notice under
        Singapore&rsquo;s Personal Data Protection Act 2012 (PDPA).
      </p>
      <div className="rounded-2xl border border-line bg-paper p-5">
        <p className="font-display text-lg font-bold text-charcoal">In short</p>
        <ul className="mt-2">
          <li>You can read everything here without telling us who you are. There are no customer accounts and no payments.</li>
          <li>We learn your name and contact details only if you write to us, and we use them to answer you.</li>
          <li>Visits are counted only if you allow it, and without your name.</li>
          <li>We do not sell personal data, and we do not use advertising or tracking cookies.</li>
        </ul>
      </div>
    </LegalPage>
  );
}
