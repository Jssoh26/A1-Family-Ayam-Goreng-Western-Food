import Image from "next/image";
import type { MediaFeature } from "@/lib/public-data";
import { ExternalIcon } from "./Icons";
import { Reveal } from "./Reveal";
import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";

/**
 * Editorial "Featured in" cards. Only what the admin recorded is shown: the
 * publication's real logo if one was supplied (otherwise its name in type), the
 * article title as published, a date only once it was verified, and a thumbnail
 * only when permission to use it is recorded.
 */
export async function FeaturedIn({ media }: { media: MediaFeature[] }) {
  const { t } = await getI18n();
  return (
    <ul className={`grid gap-6 ${media.length > 1 ? "md:grid-cols-2" : "max-w-2xl"}`}>
      {media.map((m, i) => (
        <Reveal as="li" key={m.id} delay={i * 110} variant="up" className="h-full">
          <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-paper shadow-[var(--shadow-card)] ring-1 ring-black/5 transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-yolk via-yolk-deep to-chili" />
            {m.thumbnail && (
              <div className="relative aspect-[16/9] overflow-hidden bg-cream-deep">
                <Image src={m.thumbnail.src} alt={m.thumbnail.alt} fill sizes="(min-width: 768px) 560px, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
              </div>
            )}
            <div className="flex flex-1 flex-col p-6 sm:p-8">
              <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                {m.logo ? (
                  <Image src={m.logo.src} alt={m.logo.alt} width={200} height={78} className="h-12 w-auto max-w-[13rem] object-contain object-left sm:h-14" />
                ) : (
                  <p className="font-display text-xl font-bold italic leading-tight text-charcoal">{m.publication}</p>
                )}
                {m.dateText && (
                  <time dateTime={m.dateIso ?? undefined} className="rounded-full bg-cream-deep px-3 py-1 text-xs font-semibold text-muted">{m.dateText}</time>
                )}
              </header>
              {m.logo && <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-chili-deep">{m.publication}</p>}
              <h3 className={`${m.logo ? "mt-1" : "mt-5"} font-display text-2xl font-bold leading-snug text-charcoal`}>&ldquo;{m.title}&rdquo;</h3>
              {m.summary && <p className="mt-3 leading-relaxed text-muted">{m.summary}</p>}
              <a href={m.url} target="_blank" rel="noopener noreferrer"
                className="mt-auto inline-flex items-center gap-2 self-start pt-6 font-semibold text-leaf-deep after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-[1.75rem] focus-visible:after:ring-4 focus-visible:after:ring-yolk">
                {t.story.readArticle} <ExternalIcon />
                <span className="sr-only">{fmt(t.story.articleSr, { title: m.title, publication: m.publication })}</span>
              </a>
            </div>
          </article>
        </Reveal>
      ))}
    </ul>
  );
}
