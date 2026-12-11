import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { FoodImage } from "@/components/site/FoodImage";
import { ArrowIcon, ClockIcon, ExternalIcon, PinIcon, StarIcon } from "@/components/site/Icons";
import { Parallax } from "@/components/site/Parallax";
import { Reveal } from "@/components/site/Reveal";
import { SectionHeading } from "@/components/site/SectionHeading";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { getContent } from "@/lib/content";
import { PriceTag } from "@/components/site/MenuBrowser";
import { getHeritage, getPublicMenu, getPublicOutlets, getPublicPromotions, getPublicReviews } from "@/lib/public-data";
import { jsonLd, pageMeta, siteUrl } from "@/lib/seo";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";
import { formatHoursToday } from "@/lib/hours";

export const metadata = pageMeta({
  title: "Old-School Singapore Western Food since 2000",
  description:
    "A1 Family Ayam Goreng & Western Food — nostalgic kopitiam-style Western food: fried chicken, chicken chop and familiar flavours. Registered in Singapore since 2000.",
  path: "/",
});

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const [hero, brand, info, menu, outlets, reviews, heritage, promos] = await Promise.all([
    getContent("home.hero"), getContent("brand"), getPublicBusinessInfo(), getPublicMenu(),
    getPublicOutlets(), getPublicReviews(), getHeritage(), getPublicPromotions(),
  ]);
  const years = yearsSince(info.registrationDate);
  const since = info.registrationDate?.slice(0, 4);
  const featured = menu.items.filter((i) => i.isFeatured).slice(0, 6);
  const showcase = featured.length ? featured : menu.items.slice(0, 6);

  const ld = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: info.name,
    url: siteUrl(),
    logo: `${siteUrl()}/brand/a1-logo.png`,
    image: `${siteUrl()}/brand/menu-board-stall.jpg`,
    servesCuisine: ["Western", "Singaporean"],
    priceRange: "$",
    sameAs: [info.instagram, info.facebook].filter(Boolean),
    ...(outlets.length
      ? {
          department: outlets.map((o) => ({
            "@type": "Restaurant",
            name: `${info.name} — ${o.name}`,
            address: { "@type": "PostalAddress", streetAddress: [o.addressLine, o.unitNo].filter(Boolean).join(" "), postalCode: o.postalCode, addressCountry: "SG", addressLocality: "Singapore" },
            ...(o.latitude && o.longitude ? { geo: { "@type": "GeoCoordinates", latitude: o.latitude, longitude: o.longitude } } : {}),
            ...(o.phone ? { telephone: o.phone } : {}),
          })),
        }
      : {}),
  };

  return (
    <>
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={jsonLd(ld)} />

      {/* ---------------- Hero ---------------- */}
      <section className="relative isolate overflow-hidden bg-charcoal text-cream" aria-labelledby="hero-title">
        <Parallax speed={0.3} max={70} className="absolute inset-x-0 -top-20 -bottom-20 -z-20">
          <Image src="/brand/menu-board-stall.jpg" alt="" fill priority sizes="100vw" className="object-cover opacity-35 blur-[2px]" />
        </Parallax>
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-charcoal/70 via-charcoal/80 to-charcoal" />
        <div className="safe-x mx-auto grid max-w-6xl items-center gap-10 py-16 sm:py-24 md:grid-cols-[1.25fr_1fr] md:py-28">
          <div className="animate-rise">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-yolk sm:text-sm">{hero?.eyebrow ?? brand?.supporting}</p>
            <h1 id="hero-title" className="mt-4 font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              {hero?.headline ?? "Some flavours never grow old."}
            </h1>
            {hero?.subheadline && <p className="mt-6 max-w-xl text-lg leading-relaxed text-cream/85 sm:text-xl">{hero.subheadline}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/menu" className={button("yolk", "lg")}>
                {hero?.primaryCta ?? "Explore Our Menu"} <ArrowIcon />
              </Link>
              <Link href="/our-story" className={button("outline", "lg", "border-cream/70 text-cream hover:bg-cream hover:text-charcoal")}>
                {hero?.secondaryCta ?? "Our Story"}
              </Link>
            </div>
            {since && (
              <p className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-cream/90">
                <span className="size-2 rounded-full bg-leaf" aria-hidden /> Registered in Singapore since {since}
              </p>
            )}
          </div>
          <Parallax speed={-0.08} max={40} className="relative mx-auto w-64 sm:w-80 md:w-full md:max-w-sm">
            <div className="animate-fade">
              <div className="absolute -inset-6 -z-10 rounded-full bg-yolk/25 blur-3xl" aria-hidden />
              <Image src="/brand/a1-logo.png" alt="A1 Family Ayam Goreng & Western Food logo — a cheerful chick in a chef's hat" width={440} height={454} priority className="rounded-[2rem] shadow-2xl ring-4 ring-yolk/40" />
            </div>
          </Parallax>
        </div>
        {brand && (
          <div className="border-t border-white/10 bg-black/30">
            <p className="safe-x mx-auto max-w-6xl py-4 text-center font-display text-lg italic text-yolk sm:text-xl">&ldquo;{brand.motto}&rdquo;</p>
          </div>
        )}
      </section>

      {/* ---------------- Heritage strip ---------------- */}
      <section className="tile-bg overflow-x-clip py-16 sm:py-20" aria-labelledby="heritage-title">
        <div className="safe-x mx-auto grid max-w-6xl gap-10 md:grid-cols-2 md:items-center">
          <Reveal variant="left">
            <SectionHeading id="heritage-title" eyebrow="Our heritage" title={years ? `Over ${Math.floor(years / 5) * 5} years of old-school Western food` : "Old-school Western food"}>
              Registered in Singapore since {since ?? "2000"}. Serving familiar flavours and keeping the spirit of old-school Singapore
              Western food alive — the comforting kind you remember from the neighbourhood coffeeshop and the school canteen.
            </SectionHeading>
            <div className="mt-8 grid grid-cols-3 gap-3 text-center">
            {[
              { k: since ?? "2000", v: "Registered" },
              { k: years !== null ? `${years}` : "—", v: "Years" },
              { k: `${heritage.media.length}`, v: "Press features" },
            ].map((s) => (
              <div key={s.v} className="rounded-2xl bg-paper px-2 py-5 shadow-[var(--shadow-card)]">
                <p className="font-display text-2xl font-bold text-charcoal sm:text-4xl">{s.k}</p>
                <p className="mt-1 text-[0.7rem] font-semibold uppercase tracking-wider text-muted sm:text-xs">{s.v}</p>
              </div>
            ))}
            </div>
            <Link href="/our-story" className={button("primary", "md", "mt-8")}>Read our story <ArrowIcon /></Link>
          </Reveal>
          <Reveal variant="right" delay={120} as="figure" className="relative">
            <div className="absolute -inset-3 -z-10 rotate-2 rounded-[1.75rem] bg-yolk/60" aria-hidden />
            <div className="overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-lift)] ring-1 ring-black/5">
              <Parallax speed={0.06} max={18} className="scale-110">
                <Image src="/brand/stall-front.jpg" alt="The A1 Family Ayam Goreng & Western Food stall front, with its menu board of dishes and the chick mascot above the counter" width={595} height={336} sizes="(min-width: 768px) 560px, 100vw" className="aspect-[16/10] w-full object-cover" />
              </Parallax>
            </div>
            <figcaption className="mt-3 text-center text-sm text-muted">Our stall, with the menu board above the counter.</figcaption>
          </Reveal>
        </div>
      </section>

      {/* ---------------- Featured food ---------------- */}
      <section className="py-16 sm:py-20" aria-labelledby="featured-title">
        <div className="safe-x mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading id="featured-title" eyebrow="From our kitchen" title={featured.length ? "Customer favourites" : "On the menu"}>
              Generous plates, familiar flavours.
            </SectionHeading>
            <Link href="/menu" className="inline-flex items-center gap-2 font-semibold text-leaf-deep hover:underline">Full menu <ArrowIcon /></Link>
          </div>
          {showcase.length ? (
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {showcase.map((item, i) => (
                <Reveal as="li" key={item.id} delay={i * 60}>
                  <TrackedLink event="featured_click" data={{ menuItemId: item.id }} href={`/menu/${item.slug}`} className="group block overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
                    <FoodImage image={item.image} name={item.name} className="aspect-[4/3]" />
                    <div className="flex items-start justify-between gap-3 p-5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-chili">{item.categoryName}</p>
                        <h3 className="mt-1 font-display text-xl font-bold text-charcoal">{item.name}</h3>
                      </div>
                      <PriceTag price={item.price} promoPrice={item.promoPrice} />
                    </div>
                  </TrackedLink>
                </Reveal>
              ))}
            </ul>
          ) : (
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <Reveal variant="left" as="figure" className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
                <Parallax speed={0.06} max={20} className="h-full scale-110">
                  <Image src="/brand/menu-board-closeup.jpg" alt="The A1 Family menu board showing fried chicken, chops, rice and spaghetti dishes" width={447} height={447} className="h-full w-full object-cover" />
                </Parallax>
              </Reveal>
              <div className="flex flex-col justify-center rounded-[var(--radius-card)] bg-paper p-8 shadow-[var(--shadow-card)]">
                <h3 className="font-display text-2xl font-bold">Our online menu is being updated</h3>
                <p className="mt-3 text-muted">
                  We&apos;re photographing our dishes and confirming prices so everything you see here matches what&apos;s served at the stall.
                  Fried chicken, chicken chop, fish &amp; chips, burgers, spaghetti and more — come by and see the full menu board.
                </p>
                <Link href="/outlets" className={button("primary", "md", "mt-6 self-start")}>Find our stall</Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ---------------- Promotions teaser ---------------- */}
      {promos.length > 0 && (
        <section className="bg-yolk py-12" aria-labelledby="promo-title">
          <div className="safe-x mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili">Limited time</p>
              <h2 id="promo-title" className="font-display text-3xl font-bold text-charcoal">{promos[0].name}</h2>
              {promos[0].description && <p className="mt-1 max-w-xl text-charcoal/80">{promos[0].description}</p>}
            </div>
            <TrackedLink event="promotion_click" data={{ promotionId: promos[0].id }} href="/promotions" className={button("primary", "lg")}>
              View {promos.length > 1 ? `${promos.length} promotions` : "promotion"} <ArrowIcon />
            </TrackedLink>
          </div>
        </section>
      )}

      {/* ---------------- Timeline preview ---------------- */}
      {heritage.timeline.length > 0 && (
        <section className="bg-charcoal py-16 text-cream sm:py-20" aria-labelledby="journey-title">
          <div className="safe-x mx-auto max-w-6xl">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-yolk">Our journey</p>
            <h2 id="journey-title" className="mt-2 font-display text-3xl font-bold sm:text-4xl">A neighbourhood story, told plate by plate</h2>
            <ol className="mt-10 grid gap-5 md:grid-cols-4">
              {heritage.timeline.map((t, i) => (
                <Reveal as="li" key={t.id} delay={i * 80} className="relative rounded-2xl border border-white/10 bg-white/5 p-5">
                  <p className="font-display text-3xl font-bold text-yolk">{t.dateLabel === "Today" ? "Today" : t.year}</p>
                  <h3 className="mt-2 font-semibold text-cream">{t.title}</h3>
                  <p className="mt-2 text-sm text-cream/70">{t.body}</p>
                  {t.sourceUrl && (
                    <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-yolk hover:underline">
                      Source: {t.sourceLabel} <ExternalIcon />
                    </a>
                  )}
                </Reveal>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* ---------------- As featured in ---------------- */}
      {heritage.media.length > 0 && (
        <section className="py-14" aria-labelledby="press-title">
          <div className="safe-x mx-auto max-w-6xl">
            <h2 id="press-title" className="text-center text-xs font-bold uppercase tracking-[0.25em] text-muted">As featured in</h2>
            <ul className="mt-6 grid gap-4 md:grid-cols-2">
              {heritage.media.map((m) => (
                <li key={m.id}>
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="group flex h-full flex-col rounded-2xl border border-line bg-paper p-6 transition hover:border-charcoal/30 hover:shadow-[var(--shadow-card)]">
                    <span className="font-display text-2xl font-bold text-charcoal">{m.publication}</span>
                    <span className="mt-1 text-sm text-muted">{m.title}{m.year ? ` · ${m.year}` : ""}</span>
                    {m.summary && <span className="mt-3 text-sm text-ink/80">{m.summary}</span>}
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep group-hover:underline">Read the article <ExternalIcon /></span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ---------------- Reviews ---------------- */}
      <section className="tile-bg py-16 sm:py-20" aria-labelledby="reviews-title">
        <div className="safe-x mx-auto max-w-6xl">
          <SectionHeading id="reviews-title" eyebrow="Kind words" title="What our customers say" />
          {reviews.length ? (
            <ul className="mt-10 grid gap-5 md:grid-cols-3">
              {reviews.slice(0, 3).map((r, i) => (
                <Reveal as="li" key={r.id} delay={i * 90} className="flex flex-col rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
                  {r.rating && (
                    <p className="flex text-yolk-deep" aria-label={`${r.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} filled={i < r.rating!} />)}
                    </p>
                  )}
                  <blockquote className="mt-3 line-clamp-6 flex-1 text-ink">&ldquo;{r.content}&rdquo;</blockquote>
                  <p className="mt-4 text-sm font-semibold">{r.reviewerName ?? "Verified customer"}</p>
                  <p className="text-xs text-muted">
                    {r.source === "google" ? "Google review" : r.source === "direct_testimonial" ? "Customer testimonial" : r.source}
                    {r.outletName ? ` · ${r.outletName}` : ""}{r.reviewDate ? ` · ${r.reviewDate}` : ""}
                  </p>
                </Reveal>
              ))}
            </ul>
          ) : (
            <p className="mt-6 max-w-xl text-muted">
              We only show genuine reviews with their original source. Reviews will appear here once they&apos;ve been verified — in the
              meantime, you can find us on {info.facebook ? <a className="underline" href={info.facebook} target="_blank" rel="noopener noreferrer">Facebook</a> : "social media"}.
            </p>
          )}
          <Link href="/reviews" className={button("outline", "md", "mt-8")}>All reviews</Link>
        </div>
      </section>

      {/* ---------------- Outlets ---------------- */}
      <section className="py-16 sm:py-20" aria-labelledby="visit-title">
        <div className="safe-x mx-auto max-w-6xl">
          <SectionHeading id="visit-title" eyebrow="Visit us" title="Find our stall" />
          {outlets.length ? (
            <ul className="mt-10 grid gap-5 md:grid-cols-2">
              {outlets.map((o, i) => (
                <Reveal as="li" key={o.id} delay={i * 100} className="rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
                  <h3 className="font-display text-2xl font-bold">{o.name}</h3>
                  {o.coffeeshopName && <p className="text-sm font-semibold text-chili">{o.coffeeshopName}</p>}
                  <p className="mt-3 flex gap-2 text-ink"><PinIcon className="mt-0.5 size-5 shrink-0 text-muted" />{o.addressLine}{o.unitNo ? `, ${o.unitNo}` : ""}, Singapore {o.postalCode}</p>
                  <p className="mt-2 flex gap-2 text-ink"><ClockIcon className="mt-0.5 size-5 shrink-0 text-muted" />{formatHoursToday(o.openingHours, o.hoursNote)}</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {o.googleMapsUrl && (
                      <TrackedLink event="directions_click" data={{ outletId: o.id }} href={o.googleMapsUrl} className={button("primary", "sm")}>Get directions</TrackedLink>
                    )}
                    <Link href="/outlets" className={button("outline", "sm")}>Hours &amp; map</Link>
                  </div>
                </Reveal>
              ))}
            </ul>
          ) : (
            <div className="mt-8 max-w-2xl rounded-2xl border border-line bg-paper p-6">
              <p className="font-semibold">Outlet details are being confirmed.</p>
              <p className="mt-2 text-muted">
                We&apos;re verifying our current stall address and opening hours so you never make a wasted trip. Follow us on social
                media for the latest updates.
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
