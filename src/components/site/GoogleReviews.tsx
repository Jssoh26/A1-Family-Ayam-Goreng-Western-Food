import { ExternalIcon, StarIcon } from "./Icons";
import { Reveal } from "./Reveal";
import type { OutletGoogleReviews } from "@/lib/google-reviews";
import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";

function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <p data-stars className="flex text-yolk-deep" role="img" aria-label={fmt(label, { n: rating })}>
      {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} filled={i < Math.round(rating)} />)}
    </p>
  );
}

/** One Google review with the attribution Google provides: author name (linked), age, and a link to the review. */
export async function GoogleReviewCard({ r, outletName, index = 0 }: { r: OutletGoogleReviews["reviews"][number]; outletName: string; index?: number }) {
  const { t } = await getI18n();
  return (
    <Reveal as="li" index={index} cols={3} className="flex flex-col rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)] ring-1 ring-black/5">
      <div className="flex items-center justify-between gap-3">
        <Stars rating={r.rating} label={t.common.stars} />
        <span className="rounded-full bg-cream-deep px-2.5 py-0.5 text-[0.7rem] font-semibold text-muted">{outletName}</span>
      </div>
      <blockquote className="mt-3 line-clamp-[8] flex-1 whitespace-pre-line text-ink">&ldquo;{r.text}&rdquo;</blockquote>
      <footer className="mt-4 text-sm">
        <p className="font-semibold">
          {r.author.uri ? <a href={r.author.uri} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">{r.author.name}</a> : r.author.name}
        </p>
        <p className="text-xs text-muted">{t.reviews.googleReview}{r.relativeTime ? ` · ${r.relativeTime}` : ""}</p>
        {r.googleMapsUri && (
          <a href={r.googleMapsUri} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-leaf-deep hover:underline">
            {t.reviews.readOnGoogle} <ExternalIcon /><span className="sr-only"> {t.common.newTab}</span>
          </a>
        )}
      </footer>
    </Reveal>
  );
}

/** Per-outlet rating line. Ratings are never combined across outlets. */
export async function OutletRating({ g }: { g: OutletGoogleReviews }) {
  const { t, intl } = await getI18n();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {g.rating !== null && (
        <p className="flex items-center gap-2 text-sm">
          <span className="font-display text-2xl font-bold text-charcoal">{g.rating.toFixed(1)}</span>
          <Stars rating={g.rating} label={t.common.stars} />
          <span className="text-muted">{t.reviews.onGoogle}{g.userRatingCount !== null ? ` · ${fmt(t.reviews.ratings, { n: g.userRatingCount.toLocaleString(intl) })}` : ""}</span>
        </p>
      )}
      {g.googleMapsUri && (
        <a href={g.googleMapsUri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep hover:underline">
          {t.reviews.readAll} <ExternalIcon />
        </a>
      )}
    </div>
  );
}

