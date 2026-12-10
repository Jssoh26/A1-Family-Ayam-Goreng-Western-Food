import Image from "next/image";
import Link from "next/link";
import { getContent } from "@/lib/content";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";
import { FacebookIcon, InstagramIcon } from "./Icons";
import { TrackedLink } from "./Track";

export async function SiteFooter() {
  const [info, brand] = await Promise.all([getPublicBusinessInfo(), getContent("brand")]);
  const year = new Date().getFullYear();
  const since = info.registrationDate?.slice(0, 4);
  const years = yearsSince(info.registrationDate);
  return (
    <footer className="bg-charcoal text-cream/85">
      <div className="safe-x mx-auto max-w-6xl py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Image src="/brand/a1-logo-256.webp" alt="A1 Family logo" width={56} height={56} className="rounded-full ring-2 ring-yolk/70" />
              <div>
                <p className="font-display text-xl font-bold text-cream">{info.name}</p>
                {since && <p className="text-sm text-yolk">Registered in Singapore since {since}{years ? ` · ${years} years` : ""}</p>}
              </div>
            </div>
            {brand && (
              <p className="mt-5 font-display text-2xl italic leading-snug text-cream">&ldquo;{brand.motto}&rdquo;</p>
            )}
            {brand?.supporting && <p className="mt-1 text-sm uppercase tracking-[0.18em] text-yolk/80">{brand.supporting}</p>}
            <div className="mt-6 flex gap-3">
              {info.instagram && (
                <TrackedLink event="social_click" href={info.instagram} className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-yolk hover:text-charcoal" aria-label="A1 Family on Instagram">
                  <InstagramIcon />
                </TrackedLink>
              )}
              {info.facebook && (
                <TrackedLink event="social_click" href={info.facebook} className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-yolk hover:text-charcoal" aria-label="A1 Family on Facebook">
                  <FacebookIcon />
                </TrackedLink>
              )}
            </div>
          </div>
          <nav aria-label="Footer">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-yolk">Explore</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[["/menu", "Menu"], ["/our-story", "Our Story"], ["/outlets", "Outlets & hours"], ["/promotions", "Promotions"], ["/reviews", "Reviews"], ["/contact", "Contact us"]].map(([href, l]) => (
                <li key={href}><Link className="hover:text-yolk" href={href}>{l}</Link></li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-yolk">Information</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link className="hover:text-yolk" href="/notices">Allergens, pricing &amp; notices</Link></li>
              <li><Link className="hover:text-yolk" href="/privacy">Privacy Policy</Link></li>
              <li><Link className="hover:text-yolk" href="/terms">Terms &amp; Conditions</Link></li>
            </ul>
            <dl className="mt-6 space-y-1 text-xs text-cream/60">
              <div><dt className="inline">Registered name: </dt><dd className="inline">{info.name}</dd></div>
              {info.uen && <div><dt className="inline">UEN: </dt><dd className="inline">{info.uen}</dd></div>}
            </dl>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-cream/55 sm:flex-row sm:justify-between">
          <p>© {year} {info.name}. All rights reserved.</p>
          <p>Prices in SGD. Online ordering is not available — visit us at the stall.</p>
        </div>
      </div>
    </footer>
  );
}
