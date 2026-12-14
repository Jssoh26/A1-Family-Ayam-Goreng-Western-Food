import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { FeaturedIn } from "@/components/site/FeaturedIn";
import { HomeScrollUI } from "@/components/site/HomeScrollUI";
import { HeroDecor } from "@/components/site/HeroDecor";
import { LoopScope } from "@/components/site/LoopScope";
import { Mascot } from "@/components/site/Mascot";
import { FoodImage } from "@/components/site/FoodImage";
import { GoogleReviewCard } from "@/components/site/GoogleReviews";
import { OutletCard } from "@/components/site/OutletCard";
import { JourneyTimeline } from "@/components/site/JourneyTimeline";
import { ArrowIcon, StarIcon } from "@/components/site/Icons";
import { Parallax } from "@/components/site/Parallax";
import { Reveal } from "@/components/site/Reveal";
import { SectionHeading } from "@/components/site/SectionHeading";
import { sIndex } from "@/lib/motion";
import { MenuBoardBanner } from "@/components/site/MenuBoardBanner";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { contentFor, englishFields, heritageFor, menuFor, promotionsFor } from "@/lib/localize";
import { getPublicGoogleReviews } from "@/lib/google-reviews";
import { getPublicInstagram } from "@/lib/instagram";
import { InstagramFeed } from "@/components/site/InstagramFeed";
import { PriceTag } from "@/components/site/MenuBrowser";
import { getPublicHolidays, getPublicOutlets, getPublicReviews } from "@/lib/public-data";
import { HOME_SLOTS, getPublicPopularity } from "@/lib/popularity";
import { mapLabels, toMapOutlets } from "@/lib/outlet-view";
import { OutletMap } from "@/components/site/OutletMap";
import { OutletSelectable } from "@/components/site/OutletStatus";
import { jsonLd, pageMeta, siteUrl } from "@/lib/seo";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";
import { around, fmt } from "@/i18n/messages";
import { i18nFor, pageLocale } from "@/i18n/server";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.home.metaTitle, description: t.home.metaDescription, path: "/", locale });
}

export default async function HomePage({ params }: Props) {
  const { t, href, intl, locale } = i18nFor(await pageLocale(params));
  const h = t.home;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const [hero, heroEnglish, brand, info, menu, outlets, reviews, heritage, promos, instagram, popularity] = await Promise.all([
    contentFor("home.hero", locale), englishFields("home.hero", locale), contentFor("brand", locale), getPublicBusinessInfo(), menuFor(locale),
    getPublicOutlets(), getPublicReviews(), heritageFor(locale), promotionsFor(locale), getPublicInstagram(), getPublicPopularity(),
  ]);
  // On translated pages, hero text that has no published translation yet is
  // shown in English (marked lang="en"); the two buttons use our own wording.
  const enLang = (field: string) => (heroEnglish.has(field) ? "en-SG" : undefined);
  const cta = (field: "primaryCta" | "secondaryCta", ours: string) => (hero && !heroEnglish.has(field) ? hero[field] : ours);
  const primaryCta = cta("primaryCta", h.exploreMenu);
  const secondaryCta = cta("secondaryCta", h.ourStory);
  const [google, holidays] = await Promise.all([getPublicGoogleReviews(outlets), getPublicHolidays()]);
  const mapOutlets = toMapOutlets(outlets, holidays, (o) => href(`/outlets#${o.slug}`), new Date(), t.hours);
  // Up to three, alternating outlets so each is represented; each card names its outlet.
  const googlePicks = (google ?? []).flatMap((g) => g.reviews.map((r, i) => ({ r, outletName: g.outletName, i })))
    .sort((a, b) => a.i - b.i || Number(b.r.featured) - Number(a.r.featured)).slice(0, 3);
  const years = yearsSince(info.registrationDate);
  const since = info.registrationDate?.slice(0, 4);
  // "Our Most Popular Dishes": the six most-opened available main dishes of the
  // last 30 days (src/lib/popularity.ts). Places that real visits can't fill
  // yet go to Chef’s Picks (dishes an admin marked "featured"), labelled as such.
  // Only if there are neither is it simply the first dishes on the menu.
  const byId = new Map(menu.items.map((i) => [i.id, i]));
  const ranked = popularity.home.flatMap((p) => {
    const item = byId.get(p.id);
    return item?.isAvailable ? [{ item, rank: p.rank }] : [];
  });
  const picks = menu.items.filter((i) => i.isFeatured && i.isAvailable && !ranked.some((r) => r.item.id === i.id));
  const showcase: { item: (typeof menu.items)[number]; rank: number | null; pick: boolean }[] = [
    ...ranked.map((r) => ({ ...r, pick: false })),
    ...picks.slice(0, HOME_SLOTS - ranked.length).map((item) => ({ item, rank: null, pick: true })),
  ];
  if (!showcase.length) showcase.push(...menu.items.filter((i) => i.isAvailable).slice(0, HOME_SLOTS).map((item) => ({ item, rank: null, pick: false })));
  const popularIntro = ranked.length
    ? `${h.popularBody}${showcase.length > ranked.length ? ` ${h.popularFill}` : ""}`
    : picks.length ? h.popularNone : h.popularNoneMenu;

  const ld = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: info.name,
    url: siteUrl(),
    logo: `${siteUrl()}/brand/a1-family-ayam-goreng-logo.png`,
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
      <HomeScrollUI label={h.sectionsAria} items={[
        { id: "hero", label: h.sections.hero }, { id: "heritage", label: h.sections.heritage }, { id: "dishes", label: h.sections.dishes },
        ...(heritage.timeline.length > 0 ? [{ id: "journey", label: h.sections.journey }] : []),
        { id: "reviews", label: h.sections.reviews }, { id: "visit", label: h.sections.visit },
      ]} />

      {/* ---------------- Hero ---------------- */}
      <section id="hero" className="screen-section relative isolate overflow-hidden bg-charcoal text-cream" aria-labelledby="hero-title">
        {/* Background layers: plain brand colours only (no photograph). The two soft glows drift very slowly while the hero is on screen. */}
        <LoopScope aria-hidden data-hero-backdrop className="absolute inset-0 -z-20 overflow-hidden">
          <div className="absolute -right-24 top-1/2 size-[34rem] -translate-y-1/2">
            <div className="hero-blob-a motion-loop size-full rounded-full bg-yolk/10 blur-3xl" />
          </div>
          <div className="absolute -left-32 -top-24 size-[22rem]">
            <div className="hero-blob-b motion-loop size-full rounded-full bg-leaf/10 blur-3xl" />
          </div>
        </LoopScope>
        {/* Ornaments at different parallax depths, behind the text and the mascot. */}
        <LoopScope aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"><HeroDecor /></LoopScope>
        <div className="safe-x mx-auto grid max-w-6xl items-center gap-10 py-16 sm:py-24 md:grid-cols-[1.25fr_1fr] md:py-28">
          <div>
            <p style={sIndex(0)} lang={hero?.eyebrow ? enLang("eyebrow") : undefined} className="hero-item text-xs font-bold uppercase tracking-[0.25em] text-yolk sm:text-sm">{hero?.eyebrow ?? brand?.supporting}</p>
            <h1 id="hero-title" lang={hero?.headline ? enLang("headline") : undefined} className="hero-title mt-4 font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              {hero?.headline ?? h.heroFallback}
            </h1>
            {hero?.subheadline && <p style={sIndex(2)} lang={enLang("subheadline")} className="hero-item mt-6 max-w-xl text-lg leading-relaxed text-cream/85 sm:text-xl">{hero.subheadline}</p>}
            <div style={sIndex(3)} className="hero-item mt-8 flex flex-wrap gap-3">
              <Link href={href("/menu")} className={button("yolk", "lg", "hero-cta")}>
                {primaryCta} <ArrowIcon />
              </Link>
              <Link href={href("/our-story")} className={button("outline", "lg", "hero-cta border-cream/70 text-cream hover:bg-cream hover:text-charcoal")}>
                {secondaryCta}
              </Link>
            </div>
            {since && (
              <p style={sIndex(4)} className="hero-item mt-8 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-cream/90">
                <span className="size-2 rounded-full bg-leaf" aria-hidden /> {fmt(t.common.registeredSince, { year: since })}
              </p>
            )}
          </div>
          <Parallax speed={-0.08} max={40} className="relative mx-auto w-64 sm:w-80 md:w-full md:max-w-md">
            <div className="hero-mascot">
              <div className="absolute -inset-6 -z-10 rounded-full bg-yolk/25 blur-3xl" aria-hidden />
              <Mascot src="/brand/a1-family-ayam-goreng-logo.png" alt={h.mascotAlt} width={400} height={400} priority sizes="(min-width: 768px) 448px, 320px"
                imageClassName="w-full rounded-[2rem] shadow-2xl ring-4 ring-yolk/40" amplitude="md" blink helloDelay={1150} />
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
      <section id="heritage" className="screen-section tile-bg overflow-x-clip py-16 sm:py-20" aria-labelledby="heritage-title">
        <div className="safe-x mx-auto grid max-w-6xl gap-10 md:grid-cols-2 md:items-center">
          <div>
            <SectionHeading id="heritage-title" eyebrow={h.heritageEyebrow} title={years ? fmt(h.heritageTitleYears, { n: Math.floor(years / 5) * 5 }) : h.heritageTitle}>
              {fmt(h.heritageBody, { year: since ?? "2000" })}
            </SectionHeading>
            <Reveal variant="stagger" delay={160}>
              <div className="mt-8 grid grid-cols-3 gap-3 text-center">
                {[
                  { k: since ?? "2000", v: h.statRegistered },
                  { k: years !== null ? `${years}` : "—", v: h.statYears },
                  { k: `${heritage.media.length}`, v: h.statPress },
                ].map((s, i) => (
                  <div key={s.v} data-s style={sIndex(i)} className="rounded-2xl bg-paper px-2 py-5 shadow-[var(--shadow-card)]">
                    <p className="font-display text-2xl font-bold text-charcoal sm:text-4xl">{s.k}</p>
                    <p className="mt-1 text-[0.7rem] font-semibold uppercase tracking-wider text-muted sm:text-xs">{s.v}</p>
                  </div>
                ))}
              </div>
              <div data-s style={sIndex(3)} className="mt-8">
                <Link href={href("/our-story")} className={button("primary", "md")}>{h.readStory} <ArrowIcon /></Link>
              </div>
            </Reveal>
          </div>
          <Reveal variant="right" delay={120} as="figure" className="relative">
            <div data-deco style={{ "--deco-rot": "2deg" } as React.CSSProperties} className="absolute -inset-3 -z-10 rounded-[1.75rem] bg-yolk/60" aria-hidden />
            {/* The frame (with its shadow) arrives first; the photo inside is then wiped into view and settles. */}
            <div className="overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-lift)] ring-1 ring-black/5">
              <div data-mask style={{ "--mask-r": "0px" } as React.CSSProperties}>
                <div data-settle>
                  <Parallax speed={0.06} max={18} className="scale-110">
                    <Image src="/brand/stall-front.jpg" alt={h.stallAlt} width={595} height={336} sizes="(min-width: 768px) 560px, 100vw" className="aspect-[16/10] w-full object-cover" />
                  </Parallax>
                </div>
              </div>
            </div>
            <figcaption className="mt-3 text-center text-sm text-muted">{h.stallCaption}</figcaption>
          </Reveal>
        </div>
      </section>

      {/* ---------------- Featured food ---------------- */}
      <section id="dishes" className="py-16 sm:py-20" aria-labelledby="featured-title">
        <div className="safe-x mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading id="featured-title" eyebrow={h.featuredEyebrow} title={h.popularTitle}>
              {popularIntro}
            </SectionHeading>
            <Link href={href("/menu")} className="inline-flex items-center gap-2 font-semibold text-leaf-deep hover:underline">{h.fullMenu} <ArrowIcon /></Link>
          </div>
          {showcase.length ? (
            <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {showcase.map(({ item, rank, pick }, i) => (
                <Reveal as="li" key={item.id} index={i} cols={3}>
                  <TrackedLink event="featured_click" data={{ menuItemId: item.id }} data-cursor="card" href={href(`/menu/${item.slug}`)} className="card-lift group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]">
                    <div className="relative">
                      <FoodImage image={item.image} name={item.name} className="aspect-[4/3]" labels={t.food} />
                      {rank !== null && (
                        <span data-s style={sIndex(1)} className="absolute left-3 top-3 rounded-full bg-chili px-3 py-1 text-sm font-bold text-white shadow" aria-label={fmt(h.rankLabel, { n: rank })}>
                          {fmt(h.rankBadge, { n: rank })}
                        </span>
                      )}
                      {pick && <span data-s style={sIndex(1)} className="absolute left-3 top-3 rounded-full bg-leaf-deep px-3 py-1 text-xs font-semibold text-white shadow">{t.menu.chefPick}</span>}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div data-s style={sIndex(2)} className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-chili">{item.categoryName}</p>
                          <h3 className="mt-1 font-display text-xl font-bold text-charcoal">{item.name}</h3>
                        </div>
                        <PriceTag price={item.price} promoPrice={item.promoPrice} labels={t.menu} />
                      </div>
                      {item.description && <p data-s style={sIndex(3)} className="mt-2 line-clamp-2 text-sm text-muted">{item.description}</p>}
                    </div>
                  </TrackedLink>
                </Reveal>
              ))}
            </ol>
          ) : (
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <Reveal variant="left" as="figure" className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
                <Parallax speed={0.06} max={20} className="h-full scale-110">
                  <Image src="/brand/menu-board-closeup.jpg" alt={h.boardAlt} width={447} height={447} className="h-full w-full object-cover" />
                </Parallax>
              </Reveal>
              <div className="flex flex-col justify-center rounded-[var(--radius-card)] bg-paper p-8 shadow-[var(--shadow-card)]">
                <h3 className="font-display text-2xl font-bold">{h.menuUpdatingTitle}</h3>
                <p className="mt-3 text-muted">{h.menuUpdatingBody}</p>
                <Link href={href("/outlets")} className={button("primary", "md", "mt-6 self-start")}>{t.common.findStall}</Link>
              </div>
            </div>
          )}
          {showcase.length > 0 && (
            <MenuBoardBanner src="/brand/banners/a1-family-signature-dishes.webp" width={2000} height={483} alt={h.bannerAlt} caption={h.bannerCaption}
              scrollHint={t.common.scrollSideways} fullSizeLabel={t.common.viewFullSize} enlargeLabel={t.common.enlarge} closeLabel={t.common.closeImage} className="mt-12">
              <Link href={href("/menu")} className="font-semibold text-cream underline-offset-4 hover:underline">{h.bannerCta} →</Link>
            </MenuBoardBanner>
          )}
        </div>
      </section>

      {/* ---------------- Promotions teaser ---------------- */}
      {promos.length > 0 && (
        <section className="bg-yolk py-12" aria-labelledby="promo-title">
          <div className="safe-x mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili">{h.limitedTime}</p>
              <h2 id="promo-title" className="font-display text-3xl font-bold text-charcoal">{promos[0].name}</h2>
              {promos[0].description && <p className="mt-1 max-w-xl text-charcoal/80">{promos[0].description}</p>}
            </div>
            <TrackedLink event="promotion_click" data={{ promotionId: promos[0].id }} href={href("/promotions")} className={button("primary", "lg")}>
              {promos.length > 1 ? fmt(h.viewPromotions, { n: promos.length }) : h.viewPromotion} <ArrowIcon />
            </TrackedLink>
          </div>
        </section>
      )}

      {/* ---------------- Our journey ---------------- */}
      {heritage.timeline.length > 0 && (
        <section id="journey" className="screen-section overflow-x-clip bg-charcoal py-16 text-cream sm:py-24" aria-labelledby="journey-title">
          <div className="safe-x mx-auto max-w-6xl">
            <Reveal className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-yolk">{h.journeyEyebrow}</p>
              <h2 id="journey-title" className="mt-2 font-display text-3xl font-bold sm:text-5xl">{h.journeyTitle}</h2>
            </Reveal>
            <div className="mt-14">
              <JourneyTimeline entries={heritage.timeline} tone="dark" labels={{ ...t.story, newTab: t.common.newTab }} />
            </div>
            <p className="mt-12 text-center">
              <Link href={href("/our-story")} className={button("outline", "md", "border-cream/60 text-cream hover:bg-cream hover:text-charcoal")}>{h.readFullStory} <ArrowIcon /></Link>
            </p>
          </div>
        </section>
      )}

      {/* ---------------- Featured in ---------------- */}
      {heritage.media.length > 0 && (
        <section className="bg-cream-deep/60 py-16 sm:py-20" aria-labelledby="press-title">
          <div className="safe-x mx-auto max-w-6xl">
            <SectionHeading id="press-title" eyebrow={h.pressEyebrow} title={h.pressTitle}>
              {h.pressBody}
            </SectionHeading>
            <div className="mt-10"><FeaturedIn media={heritage.media} /></div>
          </div>
        </section>
      )}

      {/* ---------------- Reviews ---------------- */}
      <section id="reviews" className="screen-section tile-bg py-16 sm:py-20" aria-labelledby="reviews-title">
        <div className="safe-x mx-auto max-w-6xl">
          <SectionHeading id="reviews-title" eyebrow={h.reviewsEyebrow} title={h.reviewsTitle} />
          {googlePicks.length ? (
            <>
              <ul className="mt-10 grid gap-5 md:grid-cols-3">
                {googlePicks.map(({ r, outletName }, i) => <GoogleReviewCard key={r.name} r={r} outletName={outletName} index={i} />)}
              </ul>
              <p className="mt-4 max-w-3xl text-xs text-muted">{t.reviews.selectionNote}</p>
            </>
          ) : reviews.length ? (
            <ul className="mt-10 grid gap-5 md:grid-cols-3">
              {reviews.slice(0, 3).map((r, i) => (
                <Reveal as="li" key={r.id} index={i} cols={3} className="flex flex-col rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
                  {r.rating && (
                    <p data-stars className="flex text-yolk-deep" aria-label={fmt(t.common.stars, { n: r.rating })}>
                      {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} filled={i < r.rating!} />)}
                    </p>
                  )}
                  <blockquote className="mt-3 line-clamp-6 flex-1 text-ink">&ldquo;{r.content}&rdquo;</blockquote>
                  <p className="mt-4 text-sm font-semibold">{r.reviewerName ?? h.verifiedCustomer}</p>
                  <p className="text-xs text-muted">
                    {r.source === "google" ? t.reviews.googleReview : r.source === "direct_testimonial" ? t.reviews.testimonial : r.source}
                    {r.outletName ? ` · ${r.outletName}` : ""}{r.reviewDate ? ` · ${r.reviewDate}` : ""}
                  </p>
                </Reveal>
              ))}
            </ul>
          ) : (
            <p className="mt-6 max-w-xl text-muted">
              {around(h.noReviews, "link")[0]}{info.facebook ? <a className="underline" href={info.facebook} target="_blank" rel="noopener noreferrer">Facebook</a> : h.socialMedia}{around(h.noReviews, "link")[1]}
            </p>
          )}
          <Link href={href("/reviews")} className={button("outline", "md", "mt-8")}>{h.allReviews}</Link>
        </div>
      </section>

      {/* ---------------- Instagram ---------------- */}
      {(instagram.posts.length > 0 || instagram.embeds.length > 0 || instagram.accounts.length > 0) && (
        <section className="py-16 sm:py-20" aria-labelledby="instagram-title">
          <div className="safe-x mx-auto max-w-6xl">
            <InstagramFeed data={instagram} locale={intl} l={t.ig}
              intro={<SectionHeading id="instagram-title" eyebrow={h.igEyebrow} title={h.igTitle}>
                {h.igBody}
              </SectionHeading>} />
          </div>
        </section>
      )}

      {/* ---------------- Outlets ---------------- */}
      <section id="visit" className="screen-section bg-cream-deep/60 py-16 sm:py-20" aria-labelledby="visit-title">
        <div className="safe-x mx-auto max-w-6xl">
          <SectionHeading id="visit-title" eyebrow={h.visitEyebrow} title={h.visitTitle} />
          {outlets.length ? (
            <>
              {mapOutlets.length > 0 && <OutletMap outlets={mapOutlets} holidays={holidays} labels={mapLabels(t)} className="mt-8" />}
              <ul className="mt-8 grid gap-5 md:grid-cols-2">
                {outlets.map((o, i) => (
                  <Reveal as="li" key={o.id} delay={i * 100}><OutletSelectable id={o.id}><OutletCard o={o} headingLevel={3} holidays={holidays} onMap={mapOutlets.length > 0} /></OutletSelectable></Reveal>
                ))}
              </ul>
              {info.hoursDisclaimer && <p className="mt-5 text-sm text-muted">{info.hoursDisclaimer}</p>}
              <Link href={href("/outlets")} className={button("outline", "md", "mt-6")}>{h.allOutlets} <ArrowIcon /></Link>
            </>
          ) : (
            <div className="mt-8 max-w-2xl rounded-2xl border border-line bg-paper p-6">
              <p className="font-semibold">{h.outletsPendingTitle}</p>
              <p className="mt-2 text-muted">{h.outletsPendingBody}</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
