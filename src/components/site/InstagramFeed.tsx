import type { PublicInstagram } from "@/lib/instagram";
import { InstagramIcon } from "./Icons";
import { InstagramEmbed } from "./InstagramEmbed";
import { InstagramPostCard, type IgLabels } from "./InstagramPost";
import { Reveal } from "./Reveal";
import { TrackedLink } from "./Track";

export interface FeedLabels extends IgLabels {
  featured: string; more: string; follow: string; order: string; embedTitle: string; scrollHint: string;
}

/**
 * Social gallery: one prominent featured post on the left and smaller post previews
 * beside it (a swipeable row on phones). Featured posts are shown through Instagram's
 * official embed, so they work even before the API is connected; synced posts use
 * their real cover images and play videos in an on-page player.
 */
export function InstagramFeed({ data, l, locale, intro }: { data: PublicInstagram; l: FeedLabels; locale: string; intro: React.ReactNode }) {
  const [featuredEmbed, ...moreEmbeds] = data.embeds;
  // Without an embed, the first synced post becomes the large one.
  const leadPost = featuredEmbed ? null : data.posts[0] ?? null;
  const gridPosts = (leadPost ? data.posts.slice(1) : data.posts).slice(0, 4);
  const hasSide = gridPosts.length > 0 || moreEmbeds.length > 0;

  const follow = data.accounts.length > 0 && (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      <span className="text-sm font-semibold text-muted">{l.follow}</span>
      {data.accounts.map((a) => (
        <TrackedLink key={a.username} event="social_click" href={a.url}
          className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 pointer-coarse:py-3 text-sm font-semibold text-cream transition hover:bg-charcoal/90">
          <InstagramIcon className="size-4" /> @{a.username}<span className="sr-only"> ({l.newTab})</span>
        </TrackedLink>
      ))}
    </div>
  );

  if (!featuredEmbed && !leadPost) return <>{intro}{follow}</>;

  // A single featured post: the heading and follow buttons sit beside it on wide screens.
  if (!hasSide) {
    return (
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-14">
        <div>{intro}{follow}</div>
        <Reveal variant="scale" className="mx-auto w-full max-w-md lg:max-w-none">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-yolk px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-charcoal">
            <span aria-hidden>★</span> {l.featured}
          </p>
          {featuredEmbed
            ? <InstagramEmbed shortcode={featuredEmbed.shortcode} title={l.embedTitle} initialHeight={640} />
            : leadPost && <InstagramPostCard p={leadPost} large l={l} locale={locale} />}
        </Reveal>
      </div>
    );
  }

  return (
    <>
      {intro}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:gap-8">
        <Reveal variant="scale" className="mx-auto w-full max-w-md lg:max-w-none">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-yolk px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-charcoal">
            <span aria-hidden>★</span> {l.featured}
          </p>
          {featuredEmbed
            ? <InstagramEmbed shortcode={featuredEmbed.shortcode} title={l.embedTitle} initialHeight={640} />
            : leadPost && <InstagramPostCard p={leadPost} large l={l} locale={locale} />}
        </Reveal>

        <div className="min-w-0">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">{l.more}</p>
            {gridPosts.length > 0 ? (
              <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0"
                aria-label={l.more}>
                {gridPosts.map((p, i) => (
                  <Reveal as="li" key={p.id} delay={Math.min(i, 3) * 70} variant="scale" className="w-[68%] shrink-0 snap-start sm:w-auto">
                    <InstagramPostCard p={p} l={l} locale={locale} />
                  </Reveal>
                ))}
              </ul>
            ) : (
              <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0" aria-label={l.more}>
                {moreEmbeds.slice(0, 4).map((e) => (
                  <li key={e.shortcode} className="w-[80%] shrink-0 snap-start sm:w-auto">
                    <InstagramEmbed shortcode={e.shortcode} title={l.embedTitle} initialHeight={520} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted sm:hidden">{l.scrollHint}</p>
            {gridPosts.length > 0 && <p className="mt-3 text-xs text-muted">{l.order}</p>}
        </div>
      </div>
      {follow}
    </>
  );
}
