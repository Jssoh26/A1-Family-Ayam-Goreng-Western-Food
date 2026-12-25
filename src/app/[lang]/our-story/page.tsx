import Image from "next/image";
import Link from "next/link";
import { FeaturedIn } from "@/components/site/FeaturedIn";
import { FacebookIcon, InstagramIcon } from "@/components/site/Icons";
import { JourneyTimeline } from "@/components/site/JourneyTimeline";
import { Parallax } from "@/components/site/Parallax";
import { Reveal } from "@/components/site/Reveal";
import { Sentences } from "@/components/site/Sentences";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { contentFor, englishLang, heritageFor } from "@/lib/localize";
import { fmt } from "@/i18n/messages";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.story.metaTitle, description: t.story.metaDescription, path: "/our-story", locale });
}

export default async function StoryPage({ params }: LangProps) {
  const { t, href, intl, locale } = i18nFor(await pageLocale(params));
  const s = t.story;
  const [story, storyLang, brand, brandLang, heritage, info] = await Promise.all([
    contentFor("about.story", locale), englishLang("about.story", locale), contentFor("brand", locale), englishLang("brand", locale), heritageFor(locale), getPublicBusinessInfo(),
  ]);
  const years = yearsSince(info.registrationDate);
  const registered = info.registrationDate
    ? new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "Asia/Singapore" }).format(new Date(`${info.registrationDate}T12:00:00+08:00`))
    : null;
  return (
    <>
      <section className="bg-charcoal text-cream">
        <div className="safe-x mx-auto max-w-4xl py-16 text-center sm:py-24">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-yolk">{s.eyebrow}</p>
          <h1 lang={story?.title ? storyLang("title") : undefined} className="mt-4 font-display text-[min(2.25rem,10.4vw)] font-bold leading-[1.1] tracking-tight text-balance sm:text-6xl">{story?.title ?? s.titleFallback}</h1>
          {brand && <p lang={brandLang("motto")} className="mt-6 font-display text-xl italic text-yolk sm:text-2xl"><Sentences text={`“${brand.motto}”`} /></p>}
          {years !== null && registered && <p className="mt-4 text-balance text-cream/75">{fmt(s.registeredOn, { date: registered, n: years })}</p>}
        </div>
      </section>

      <div className="awning-above">
      {/* The first paragraph is the lead: larger, in the display face. The text sits in the middle of the taller pair of photos. */}
      <section className="site-wrap grid gap-12 overflow-x-clip py-16 sm:py-24 md:grid-cols-[1.2fr_1fr] md:items-center lg:gap-16">
        <div lang={storyLang("paragraphs")} className="space-y-5 text-lg leading-relaxed text-pretty text-ink">
          {story?.paragraphs.map((p, i) => <Reveal key={i} delay={Math.min(i, 4) * 60}><p className={i === 0 ? "font-display text-[1.375rem] leading-snug text-charcoal lg:text-[1.75rem]" : undefined}>{p}</p></Reveal>)}
        </div>
        <div className="space-y-4">
          <Reveal variant="right" as="figure" className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
            <div className="overflow-hidden">
              <Parallax speed={0.05} max={16} className="scale-110">
                <Image src="/brand/stall-front.jpg" alt={t.home.stallAlt} width={595} height={336} className="w-full" />
              </Parallax>
            </div>
            <figcaption className="px-4 py-3 text-xs text-cream/70">{t.home.stallCaption}</figcaption>
          </Reveal>
          <Reveal variant="right" delay={120} as="figure" className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
            <Image src="/brand/menu-board-closeup.jpg" alt={s.boardAlt} width={447} height={447} className="aspect-[16/10] w-full object-cover" />
            <figcaption className="px-4 py-3 text-xs text-cream/70">{s.boardCaption}</figcaption>
          </Reveal>
        </div>
      </section>
      </div>

      {heritage.timeline.length > 0 && (
        <section className="tile-bg overflow-x-clip py-16 sm:py-24" aria-labelledby="timeline-title">
          <div className="site-wrap">
            <Reveal className="text-center">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili-deep">{fmt(s.since, { year: heritage.timeline[0].year })}</p>
              <h2 id="timeline-title" className="mt-2 font-display text-3xl font-bold sm:text-5xl">{s.journey}</h2>
            </Reveal>
            <div className="mt-16 sm:mt-28"><JourneyTimeline entries={heritage.timeline} labels={{ ...s, newTab: t.common.newTab }} /></div>
            <p className="mx-auto mt-12 max-w-2xl text-center text-xs text-muted">{s.historicalNote}</p>
          </div>
        </section>
      )}

      <section className="site-wrap py-16 sm:py-24">
        <div className="grid gap-4 sm:gap-6 md:grid-cols-3">
          {s.values.map(([title, d]) => (
            <Reveal key={title} className="rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
              <h3 className="font-display text-xl font-bold">{title}</h3>
              <p className="mt-2 text-muted">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {(heritage.media.length > 0 || info.instagram || info.facebook) && (
        <section className="bg-cream-deep/60 py-16 sm:py-24" aria-labelledby="press">
          <div className="site-wrap">
            <h2 id="press" className="font-display text-3xl font-bold sm:text-4xl">{heritage.media.length > 0 ? s.featuredIn : s.followUs}</h2>
            {heritage.media.length > 0 && <div className="mt-8"><FeaturedIn media={heritage.media} /></div>}
            {heritage.social.length > 0 && (
              <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {heritage.social.map((p) => (
                  <li key={p.id}>
                    <a href={p.postUrl} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-xl bg-charcoal">
                      {p.imagePath ? <Image src={`/media/${p.imagePath}`} alt={p.caption ?? fmt(s.socialAlt, { platform: p.platform })} width={300} height={300} className="aspect-square object-cover transition group-hover:scale-105" /> : <span className="block p-4 text-sm text-cream">{p.caption}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              {info.instagram && <TrackedLink event="social_click" href={info.instagram} className={button("primary", "md")}><InstagramIcon /> {s.followInstagram}</TrackedLink>}
              {info.facebook && <TrackedLink event="social_click" href={info.facebook} className={button("outline", "md")}><FacebookIcon /> Facebook</TrackedLink>}
              <Link href={href("/menu")} className={button("yolk", "md")}>{t.common.seeMenu}</Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
