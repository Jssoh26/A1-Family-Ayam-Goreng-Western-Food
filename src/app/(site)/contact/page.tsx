import Script from "next/script";
import { headers } from "next/headers";
import { ContactForm } from "@/components/site/ContactForm";
import { FacebookIcon, InstagramIcon, PhoneIcon } from "@/components/site/Icons";
import { SectionHeading } from "@/components/site/SectionHeading";
import { TrackedLink } from "@/components/site/Track";
import { getPublicOutlets } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";
import { issueFormToken } from "@/lib/form-token";

export const metadata = pageMeta({ title: "Contact Us", description: "Get in touch with A1 Family Ayam Goreng & Western Food.", path: "/contact" });

export default async function ContactPage() {
  const [info, outlets, token, h] = await Promise.all([getPublicBusinessInfo(), getPublicOutlets(), Promise.resolve(issueFormToken()), headers()]);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null;
  return (
    <div className="safe-x mx-auto grid max-w-6xl gap-10 pb-20 pt-10 md:grid-cols-[1fr_1.3fr]">
      <div>
        <SectionHeading eyebrow="Contact" title="Say hello">
          Questions about our food, allergens, large orders, or feedback? Send us a message.
        </SectionHeading>
        <ul className="mt-8 space-y-3">
          {info.phone && <li><TrackedLink event="call_click" href={`tel:${info.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-2 font-semibold hover:underline"><PhoneIcon /> {info.phone}</TrackedLink></li>}
          {info.email && <li><TrackedLink event="contact_click" href={`mailto:${info.email}`} className="font-semibold hover:underline">{info.email}</TrackedLink></li>}
          {info.instagram && <li><TrackedLink event="social_click" href={info.instagram} className="inline-flex items-center gap-2 font-semibold hover:underline"><InstagramIcon /> Instagram</TrackedLink></li>}
          {info.facebook && <li><TrackedLink event="social_click" href={info.facebook} className="inline-flex items-center gap-2 font-semibold hover:underline"><FacebookIcon /> Facebook</TrackedLink></li>}
        </ul>
        {outlets.length > 0 && (
          <div className="mt-8 space-y-2 text-sm text-muted">
            {outlets.map((o) => <p key={o.id}><strong className="text-ink">{o.name}:</strong> {o.addressLine}{o.unitNo ? `, ${o.unitNo}` : ""}, Singapore {o.postalCode}</p>)}
          </div>
        )}
        <p className="mt-8 text-sm text-muted">Please don&apos;t include sensitive personal information (such as NRIC numbers or payment details) in your message.</p>
      </div>
      <div className="rounded-[var(--radius-card)] bg-paper p-6 shadow-[var(--shadow-card)] sm:p-8">
        <ContactForm token={token} outlets={outlets.map((o) => ({ id: o.id, name: o.name }))} turnstileSiteKey={siteKey} />
      </div>
      {siteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={h.get("x-nonce") ?? undefined} />}
    </div>
  );
}
