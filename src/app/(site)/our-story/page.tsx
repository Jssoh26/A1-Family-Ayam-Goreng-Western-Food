import Image from "next/image";
import Link from "next/link";
import { ExternalIcon, FacebookIcon, InstagramIcon } from "@/components/site/Icons";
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
          {story?.paragraphs.map((p, i) => <Reveal key={i}><p>{p}</p></Reveal>)}
        </div>
        <div className="space-y-4">
          <figure className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
            <Image src="/brand/menu-board-stall.jpg" alt="The illuminated menu board above the A1 Ayam Goreng & Western Food stall" width={596} height={335} className="w-full" />
            <figcaption className="px-4 py-3 text-xs text-cream/70">The menu board above our stall.</figcaption>
          </figure>
          <figure className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal shadow-[var(--shadow-card)]">
            <Image src="/brand/menu-board-closeup.jpg" alt="Close-up of the menu board: fried chicken, chicken chop, fish, rice and spaghetti dishes" width={447} height={447} className="w-full" />
            <figcaption className="px-4 py-3 text-xs text-cream/70">Fried chicken, chops, rice and spaghetti — the classics.</figcaption>
          </figure>
        </div>
      </section>

      {heritage.timeline.length > 0 && (
        <section className="tile-bg py-16 sm:py-20" aria-labelledby="timeline-title">
          <div className="safe-x mx-auto max-w-3xl">
            <h2 id="timeline-title" className="text-center font-display text-3xl font-bold sm:text-4xl">Our journey</h2>
            <ol className="relative mt-12 border-l-4 border-yolk pl-8">
              {heritage.timeline.map((t) => (
                <Reveal as="li" key={t.id} className="relative mb-10 last:mb-0">
                  <span className="absolute -left-[2.85rem] top-1 flex size-9 items-center justify-center rounded-full bg-charcoal text-xs font-bold text-yolk ring-4 ring-cream" aria-hidden>●</span>
                  <p className="text-sm font-bold uppercase tracking-wider text-chili">{t.dateLabel ?? t.year}</p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-charcoal">{t.title}</h3>
                  <p className="mt-2 text-ink/85">{t.body}</p>
                  {t.sourceUrl && (
                    <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep hover:underline">
                      {t.sourceLabel ?? "Source"} <ExternalIcon />
                    </a>
                  )}
                </Reveal>
              ))}
            </ol>
            <p className="mt-10 text-center text-xs text-muted">Historical references describe the business at the time of writing; they are not a record of continuous operation at any one location.</p>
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
            <h2 id="press" className="font-display text-3xl font-bold">As featured in</h2>
            <ul className="mt-6 grid gap-4 md:grid-cols-2">
              {heritage.media.map((m) => (
                <li key={m.id}>
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="block rounded-2xl bg-paper p-6 hover:shadow-[var(--shadow-card)]">
                    <span className="font-display text-xl font-bold">{m.publication}</span>
                    <span className="block text-sm text-muted">{m.title}{m.year ? ` (${m.year})` : ""}</span>
                  </a>
                </li>
              ))}
            </ul>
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
