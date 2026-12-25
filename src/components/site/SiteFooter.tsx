import Image from "next/image";
import Link from "next/link";
import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { contentFor, englishLang } from "@/lib/localize";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";
import { ArrowUpIcon, ExternalLabel, FacebookIcon, InstagramIcon } from "./Icons";
import { LanguageList } from "./LanguageSelector";
import { MotionSwitch } from "./MotionSwitch";
import { Reveal } from "./Reveal";
import { Sentences } from "./Sentences";
import { TrackedLink } from "./Track";

/**
 * Footer links are small text on a desktop. On a touch screen each one becomes a full-width row at least 44px tall, so a thumb can
 * hit it. `pointer-coarse:` means touch screens only.
 *
 * Layout: the brand, then two columns of links. On phones and upright tablets the brand takes the full width and the two columns stand side by
 * side underneath (one long list would be twice as tall); from 1024px all three stand next to each other. The last bar holds the legal line on
 * one side and the page's own controls (Motion & 3D, back to top) on the other.
 */
const listLink = "transition-colors duration-200 hover:text-yolk pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center";
const listGap = "mt-4 space-y-2.5 pointer-coarse:mt-2 pointer-coarse:space-y-0 text-sm";
const heading = "text-xs font-bold uppercase tracking-[0.2em] text-yolk";
const social = "inline-flex size-11 items-center justify-center rounded-full bg-white/10 transition-[background-color,color,translate] duration-300 hover:-translate-y-0.5 hover:bg-yolk hover:text-charcoal";

export async function SiteFooter() {
  const { t, href, locale } = await getI18n();
  const [info, brand, brandLang] = await Promise.all([getPublicBusinessInfo(), contentFor("brand", locale), englishLang("brand", locale)]);
  const year = new Date().getFullYear();
  const since = info.registrationDate?.slice(0, 4);
  const years = yearsSince(info.registrationDate);
  const explore: [string, string][] = [
    ["/menu", t.nav.items.menu.label], ["/our-story", t.nav.items.story.label], ["/outlets", t.footer.outletsHours],
    ["/promotions", t.nav.items.promotions.label], ["/reviews", t.nav.items.reviews.label], ["/contact", t.footer.contactUs],
  ];
  return (
    <footer id="site-footer" className="bg-charcoal text-cream/85">
      <div className="site-wrap pt-14 pb-10">
        <Reveal className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-10 lg:grid-cols-[1.4fr_1fr_1fr]">
          <div className="col-span-2 md:grid md:grid-cols-2 md:items-center md:gap-x-10 lg:col-span-1 lg:block">
            <div className="flex items-center gap-4">
              <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={56} height={56} className="shrink-0 rounded-full ring-2 ring-yolk/70" />
              <div>
                <p className="font-display text-xl font-bold leading-snug text-balance text-cream">{info.name}</p>
                {since && (
                  <p className="dot-list mt-0.5 text-sm text-yolk max-[22rem]:text-[0.8125rem]">
                    <span><span>{fmt(t.common.registeredSince, { year: since })}</span>{years ? <> <span>{fmt(t.common.yearsCount, { n: years })}</span></> : null}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="mt-6 md:mt-0 lg:mt-6">
              {brand && <p lang={brandLang("motto")} className="font-display text-[clamp(1.25rem,6.3vw,1.5rem)] italic leading-snug text-cream"><Sentences text={`“${brand.motto}”`} /></p>}
              {brand?.supporting && <p lang={brandLang("supporting")} className="mt-2 text-sm uppercase tracking-[0.18em] text-yolk/80"><Sentences text={brand.supporting} /></p>}
              <div className="mt-6 flex gap-3">
                {info.instagram && <TrackedLink event="social_click" href={info.instagram} className={social} aria-label={t.common.instagramAria}><InstagramIcon /></TrackedLink>}
                {info.facebook && <TrackedLink event="social_click" href={info.facebook} className={social} aria-label={t.common.facebookAria}><FacebookIcon /></TrackedLink>}
              </div>
            </div>
          </div>
          <nav aria-label={t.footer.label}>
            <p className={heading}>{t.footer.explore}</p>
            <ul className={listGap}>
              {explore.map(([path, l]) => (
                <li key={path}><Link className={listLink} href={href(path)}>{l}</Link></li>
              ))}
              {info.grabfoodUrl && (
                <li>
                  <TrackedLink event="order_click" href={info.grabfoodUrl} className={`inline-flex items-center ${listLink}`}>
                    <ExternalLabel text={t.footer.orderGrab} /><span className="sr-only"> {t.footer.grabNewTab}</span>
                  </TrackedLink>
                </li>
              )}
            </ul>
          </nav>
          <div>
            <p className={heading}>{t.footer.information}</p>
            <ul className={listGap}>
              <li><Link className={listLink} href={href("/notices")}>{t.footer.notices}</Link></li>
              <li><Link className={listLink} href={href("/privacy")}>{t.footer.privacy}</Link></li>
              <li><Link className={listLink} href={href("/terms")}>{t.footer.terms}</Link></li>
            </ul>
            <p className={`mt-8 ${heading}`}>{t.lang.label}</p>
            <LanguageList className="mt-2 text-sm pointer-coarse:mt-0.5" listClassName="gap-x-5 pointer-coarse:gap-x-2" linkClassName="inline-flex min-h-9 items-center justify-start underline-offset-4 transition-colors duration-200 hover:text-yolk hover:underline pointer-coarse:min-h-11 pointer-coarse:min-w-11" activeClassName="font-semibold text-yolk" />
          </div>
        </Reveal>
        <div className="mt-12 flex flex-col gap-6 border-t border-white/10 pt-6 md:flex-row-reverse md:items-start md:justify-between md:gap-10">
          <div className="flex shrink-0 items-start justify-between gap-x-8 gap-y-2 text-sm">
            <MotionSwitch label={t.footer.motion} deviceHint={t.footer.motionDevice} />
            <a href="#top" className="group/top inline-flex min-h-9 shrink-0 items-center gap-2 transition-colors duration-200 hover:text-yolk pointer-coarse:min-h-11">
              {t.footer.backToTop}
              <ArrowUpIcon className="size-4 transition-[translate] duration-300 group-hover/top:-translate-y-1" />
            </a>
          </div>
          <div className="space-y-1 text-xs leading-relaxed text-cream/60 md:pt-1.5">
            <p><Sentences text={`© ${year} ${info.name}. ${t.footer.rights}`} /></p>
            <dl className="flex flex-wrap gap-x-4">
              <div className="text-balance"><dt className="inline">{t.footer.registeredName} </dt><dd className="inline">{info.name}</dd></div>
              {info.uen && <div><dt className="inline">{t.footer.uen} </dt><dd className="inline">{info.uen}</dd></div>}
            </dl>
          </div>
        </div>
      </div>
    </footer>
  );
}
