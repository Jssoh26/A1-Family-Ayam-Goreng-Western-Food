import Image from "next/image";
import Link from "next/link";
import { FeaturedIn } from "@/components/site/FeaturedIn";
import { FacebookIcon, InstagramIcon } from "@/components/site/Icons";
import { JourneyTimeline } from "@/components/site/JourneyTimeline";
import { Parallax } from "@/components/site/Parallax";
import { Reveal } from "@/components/site/Reveal";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { getContent } from "@/lib/content";
import { getHeritage } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo, yearsSince } from "@/lib/settings";

export const metadata = pageMeta({
  title: "Our Story — Old-School Western Food since 2000",
  description: "The story of A1 Family Ayam Goreng & Western Food: a neighbourhood kopitiam Western food stall registered in Singapore in 2000.",
  path: "/our-story",
});

export default async function StoryPage() {
  const [story, brand, heritage, info] = await Promise.all([getContent("about.story"), getContent("brand"), getHeritage(), getPublicBusinessInfo()]);
  const years = yearsSince(info.registrationDate);
  return (
    <>
      <section className="bg-charcoal text-cream">
        <div className="safe-x mx-auto max-w-4xl py-16 text-center sm:py-24">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-yolk">Our story</p>
          <h1 className="mt-4 font-display text-4xl font-bold leading-tight sm:text-6xl">{story?.title ?? "A neighbourhood Western food stall"}</h1>
          {brand && <p className="mt-6 font-display text-xl italic text-yolk sm:text-2xl">&ldquo;{brand.motto}&rdquo;</p>}
          {years !== null && <p className="mt-4 text-cream/75">Registered in Singapore on 10 October 2000 — {years} years and counting.</p>}
        </div>
      </section>

      <section className="safe-x mx-auto grid max-w-6xl gap-12 py-16 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5 text-lg leading-relaxed text-ink">
          {story?.paragraphs.map((p, i) => <Reveal key={i} delay={Math.min(i, 4) * 60}><p>{p}</p></Reveal>)}
        </div>
        <div className="space-y-4">
          <Reveal variant="right" as="figure" className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
            <div className="overflow-hidden">
              <Parallax speed={0.05} max={16} className="scale-110">
                <Image src="/brand/stall-front.jpg" alt="The A1 Family Ayam Goreng & Western Food stall front, with its menu board of dishes and the chick mascot above the counter" width={595} height={336} className="w-full" />
              </Parallax>
            </div>
            <figcaption className="px-4 py-3 text-xs text-cream/70">Our stall, with the menu board above the counter.</figcaption>
          </Reveal>
          <Reveal variant="right" delay={120} as="figure" className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
            <Image src="/brand/menu-board-closeup.jpg" alt="Close-up of the menu board: fried chicken, chicken chop, fish, rice and spaghetti dishes" width={447} height={447} className="w-full" />
            <figcaption className="px-4 py-3 text-xs text-cream/70">Fried chicken, chops, rice and spaghetti — the classics.</figcaption>
          </Reveal>
        </div>
      </section>

      {heritage.timeline.length > 0 && (
        <section className="tile-bg overflow-x-clip py-16 sm:py-24" aria-labelledby="timeline-title">
          <div className="safe-x mx-auto max-w-5xl">
            <Reveal className="text-center">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili">Since {heritage.timeline[0].year}</p>
              <h2 id="timeline-title" className="mt-2 font-display text-3xl font-bold sm:text-5xl">Our journey</h2>
            </Reveal>
            <div className="mt-14"><JourneyTimeline entries={heritage.timeline} /></div>
            <p className="mx-auto mt-12 max-w-2xl text-center text-xs text-muted">Historical references describe the business at the time of writing; they are not a record of continuous operation at any one location.</p>
          </div>
        </section>
      )}

      <section className="safe-x mx-auto max-w-6xl py-16">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            ["Familiar flavours", "Old-school, Hainanese-influenced coffeeshop Western food — the comfort food many Singaporeans grew up with."],
            ["Generous, honest plates", "Satisfying meals at neighbourhood prices, cooked to order at the stall."],
            ["For every generation", "Keeping traditional local Western food alive for families old and new."],
          ].map(([t, d]) => (
            <Reveal key={t} className="rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
              <h3 className="font-display text-xl font-bold">{t}</h3>
              <p className="mt-2 text-muted">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {(heritage.media.length > 0 || info.instagram || info.facebook) && (
        <section className="bg-cream-deep py-16" aria-labelledby="press">
          <div className="safe-x mx-auto max-w-6xl">
            <h2 id="press" className="font-display text-3xl font-bold sm:text-4xl">{heritage.media.length > 0 ? "Featured in" : "Follow us"}</h2>
            {heritage.media.length > 0 && <div className="mt-8"><FeaturedIn media={heritage.media} /></div>}
            {heritage.social.length > 0 && (
              <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {heritage.social.map((p) => (
                  <li key={p.id}>
                    <a href={p.postUrl} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-xl bg-charcoal">
                      {p.imagePath ? <Image src={`/media/${p.imagePath}`} alt={p.caption ?? `A1 Family on ${p.platform}`} width={300} height={300} className="aspect-square object-cover transition group-hover:scale-105" /> : <span className="block p-4 text-sm text-cream">{p.caption}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              {info.instagram && <TrackedLink event="social_click" href={info.instagram} className={button("primary", "md")}><InstagramIcon /> Follow on Instagram</TrackedLink>}
              {info.facebook && <TrackedLink event="social_click" href={info.facebook} className={button("outline", "md")}><FacebookIcon /> Facebook</TrackedLink>}
              <Link href="/menu" className={button("yolk", "md")}>See the menu</Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
