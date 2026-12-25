import Script from "next/script";
import { headers } from "next/headers";
import { ContactForm } from "@/components/site/ContactForm";
import { FacebookIcon, InstagramIcon, PhoneIcon } from "@/components/site/Icons";
import { Mascot } from "@/components/site/Mascot";
import { Reveal } from "@/components/site/Reveal";
import { PageHeader } from "@/components/site/PageHeader";
import { TrackedLink } from "@/components/site/Track";
import { sIndex } from "@/lib/motion";
import { getPublicOutlets } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";
import { issueFormToken } from "@/lib/form-token";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.contact.metaTitle, description: t.contact.metaDescription, path: "/contact", locale });
}

export default async function ContactPage({ params }: LangProps) {
  const { t } = i18nFor(await pageLocale(params));
  const c = t.contact;
  const [info, outlets, token, h] = await Promise.all([getPublicBusinessInfo(), getPublicOutlets(), Promise.resolve(issueFormToken()), headers()]);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null;
  return (
    <>
    <PageHeader eyebrow={c.eyebrow} title={c.title}>{c.intro}</PageHeader>
    <div className="site-wrap grid gap-10 pb-20 pt-8 sm:pt-12 md:grid-cols-[1fr_1.65fr] lg:grid-cols-[1fr_1.3fr] lg:gap-16">
      <div>
        <Reveal variant="stagger">
        <ul className="flex flex-wrap gap-x-7 gap-y-3 md:block md:space-y-3">
          {info.phone && <li data-s style={sIndex(0)}><TrackedLink event="call_click" href={`tel:${info.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-2 font-semibold hover:underline pointer-coarse:min-h-11"><PhoneIcon /> {info.phone}</TrackedLink></li>}
          {info.email && <li data-s style={sIndex(1)}><TrackedLink event="contact_click" href={`mailto:${info.email}`} className="font-semibold hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">{info.email}</TrackedLink></li>}
          {info.instagram && <li data-s style={sIndex(2)}><TrackedLink event="social_click" href={info.instagram} className="inline-flex items-center gap-2 font-semibold hover:underline pointer-coarse:min-h-11"><InstagramIcon /> Instagram</TrackedLink></li>}
          {info.facebook && <li data-s style={sIndex(3)}><TrackedLink event="social_click" href={info.facebook} className="inline-flex items-center gap-2 font-semibold hover:underline pointer-coarse:min-h-11"><FacebookIcon /> Facebook</TrackedLink></li>}
        </ul>
        {outlets.length > 0 && (
          <div data-s style={sIndex(4)} className="mt-8 space-y-2 text-sm text-muted">
            {outlets.map((o) => <p key={o.id}><strong className="text-ink">{o.name}:</strong> <span translate="no">{o.addressLine}{o.unitNo && <>, <span className="whitespace-nowrap">{o.unitNo}</span></>}, <span className="whitespace-nowrap">Singapore {o.postalCode}</span></span></p>)}
          </div>
        )}
        <p data-s style={sIndex(5)} className="mt-8 text-sm text-muted">{c.sensitive}</p>
        </Reveal>
        {/* The brand mascot, welcoming visitors. Decorative: it sits beside the text, never over the form. */}
        <Reveal className="mt-10 flex items-end gap-4">
          <Mascot src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={400} height={400} sizes="128px" blink className="shrink-0"
            imageClassName="pointer-events-none size-24 rounded-full shadow-lg ring-4 ring-yolk/60 sm:size-32 md:max-lg:size-20" />
          <p className="relative mb-4 max-w-[17rem] rounded-2xl rounded-bl-sm bg-yolk px-4 py-3 font-display text-lg font-semibold leading-snug text-balance text-charcoal md:max-lg:text-base shadow-[var(--shadow-card)]">{c.mascotHello}</p>
        </Reveal>
      </div>
      <div className="rounded-[var(--radius-card)] bg-paper p-6 shadow-[var(--shadow-card)] sm:p-8">
        <ContactForm token={token} outlets={outlets.map((o) => ({ id: o.id, name: o.name }))} turnstileSiteKey={siteKey} />
      </div>
      {siteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={h.get("x-nonce") ?? undefined} />}
    </div>
    </>
  );
}
