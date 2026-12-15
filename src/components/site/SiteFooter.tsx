import Image from "next/image";
import Link from "next/link";
import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { contentFor } from "@/lib/localize";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";
import { ExternalIcon, FacebookIcon, InstagramIcon } from "./Icons";
import { LanguageList } from "./LanguageSelector";
import { Reveal } from "./Reveal";
import { TrackedLink } from "./Track";

/**
 * Footer links are small text on a desktop. On a touch screen each one becomes a full-width row at least 44px tall, so a thumb can
 * hit it. `pointer-coarse:` means touch screens only: with a mouse the footer looks exactly as before.
 */
const listLink = "transition-colors duration-200 hover:text-yolk pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center";
const listGap = "mt-4 space-y-2.5 pointer-coarse:space-y-0 text-sm";

export async function SiteFooter() {
  const { t, href, locale } = await getI18n();
  const [info, brand] = await Promise.all([getPublicBusinessInfo(), contentFor("brand", locale)]);
  const year = new Date().getFullYear();
  const since = info.registrationDate?.slice(0, 4);
  const years = yearsSince(info.registrationDate);
  const explore: [string, string][] = [
    ["/menu", t.nav.items.menu.label], ["/our-story", t.nav.items.story.label], ["/outlets", t.footer.outletsHours],
    ["/promotions", t.nav.items.promotions.label], ["/reviews", t.nav.items.reviews.label], ["/contact", t.footer.contactUs],
  ];
  return (
    <footer className="bg-charcoal text-cream/85">
      <div className="safe-x mx-auto max-w-6xl py-14">
        <Reveal className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={56} height={56} className="rounded-full ring-2 ring-yolk/70" />
              <div>
                <p className="font-display text-xl font-bold text-balance text-cream">{info.name}</p>
                {since && <p className="text-sm text-yolk">{fmt(t.common.registeredSince, { year: since })}{years ? ` · ${fmt(t.common.yearsCount, { n: years })}` : ""}</p>}
              </div>
            </div>
            {brand && (
              <p className="mt-5 font-display text-2xl italic leading-snug text-cream">&ldquo;{brand.motto}&rdquo;</p>
            )}
            {brand?.supporting && <p className="mt-1 text-sm uppercase tracking-[0.18em] text-yolk/80">{brand.supporting}</p>}
            <div className="mt-6 flex gap-3">
              {info.instagram && (
                <TrackedLink event="social_click" href={info.instagram} className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 transition-[background-color,color,translate] duration-300 hover:-translate-y-0.5 hover:bg-yolk hover:text-charcoal" aria-label={t.common.instagramAria}>
                  <InstagramIcon />
                </TrackedLink>
              )}
              {info.facebook && (
                <TrackedLink event="social_click" href={info.facebook} className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 transition-[background-color,color,translate] duration-300 hover:-translate-y-0.5 hover:bg-yolk hover:text-charcoal" aria-label={t.common.facebookAria}>
                  <FacebookIcon />
                </TrackedLink>
              )}
            </div>
          </div>
          <nav aria-label={t.footer.label}>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-yolk">{t.footer.explore}</p>
            <ul className={listGap}>
              {explore.map(([path, l]) => (
                <li key={path}><Link className={listLink} href={href(path)}>{l}</Link></li>
              ))}
              {info.grabfoodUrl && (
                <li>
                  <TrackedLink event="order_click" href={info.grabfoodUrl} className={`inline-flex items-center gap-1.5 ${listLink}`}>
                    {t.footer.orderGrab}<ExternalIcon /><span className="sr-only"> {t.footer.grabNewTab}</span>
                  </TrackedLink>
                </li>
              )}
            </ul>
          </nav>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-yolk">{t.footer.information}</p>
            <ul className={listGap}>
              <li><Link className={listLink} href={href("/notices")}>{t.footer.notices}</Link></li>
              <li><Link className={listLink} href={href("/privacy")}>{t.footer.privacy}</Link></li>
              <li><Link className={listLink} href={href("/terms")}>{t.footer.terms}</Link></li>
            </ul>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-yolk">{t.lang.label}</p>
            <LanguageList className="mt-2 text-sm" linkClassName="inline-flex min-h-9 items-center justify-center underline-offset-4 hover:text-yolk hover:underline pointer-coarse:min-h-11 pointer-coarse:min-w-11" activeClassName="font-semibold text-yolk" />
            <dl className="mt-6 space-y-1 text-xs text-cream/60">
              <div className="text-balance"><dt className="inline">{t.footer.registeredName} </dt><dd className="inline">{info.name}</dd></div>
              {info.uen && <div><dt className="inline">{t.footer.uen} </dt><dd className="inline">{info.uen}</dd></div>}
            </dl>
          </div>
        </Reveal>
        <div className="mt-12 border-t border-white/10 pt-6 text-xs text-cream/55">
          <p className="text-balance">© {year} {info.name}. {t.footer.rights}</p>
        </div>
      </div>
    </footer>
  );
}
