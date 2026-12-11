import { ExternalIcon, StarIcon } from "./Icons";
import { Reveal } from "./Reveal";
import type { OutletGoogleReviews } from "@/lib/google-reviews";

function Stars({ rating }: { rating: number }) {
  return (
    <p className="flex text-yolk-deep" role="img" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} filled={i < Math.round(rating)} />)}
    </p>
  );
}

/** One Google review with the attribution Google provides: author name (linked), age, and a link to the review. */
export function GoogleReviewCard({ r, outletName, delay = 0 }: { r: OutletGoogleReviews["reviews"][number]; outletName: string; delay?: number }) {
  return (
    <Reveal as="li" delay={delay} className="flex flex-col rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)] ring-1 ring-black/5">
      <div className="flex items-center justify-between gap-3">
        <Stars rating={r.rating} />
        <span className="rounded-full bg-cream-deep px-2.5 py-0.5 text-[0.7rem] font-semibold text-muted">{outletName}</span>
      </div>
      <blockquote className="mt-3 line-clamp-[8] flex-1 whitespace-pre-line text-ink">&ldquo;{r.text}&rdquo;</blockquote>
      <footer className="mt-4 text-sm">
        <p className="font-semibold">
          {r.author.uri ? <a href={r.author.uri} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">{r.author.name}</a> : r.author.name}
        </p>
        <p className="text-xs text-muted">Google review{r.relativeTime ? ` · ${r.relativeTime}` : ""}</p>
        {r.googleMapsUri && (
          <a href={r.googleMapsUri} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-leaf-deep hover:underline">
            Read on Google Maps <ExternalIcon /><span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </footer>
    </Reveal>
  );
}

/** Per-outlet rating line. Ratings are never combined across outlets. */
export function OutletRating({ g }: { g: OutletGoogleReviews }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {g.rating !== null && (
        <p className="flex items-center gap-2 text-sm">
          <span className="font-display text-2xl font-bold text-charcoal">{g.rating.toFixed(1)}</span>
          <Stars rating={g.rating} />
          <span className="text-muted">on Google{g.userRatingCount !== null ? ` · ${g.userRatingCount.toLocaleString("en-SG")} ratings` : ""}</span>
        </p>
      )}
      {g.googleMapsUri && (
        <a href={g.googleMapsUri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep hover:underline">
          Read all reviews on Google Maps <ExternalIcon />
        </a>
      )}
    </div>
  );
}

export const GOOGLE_SELECTION_NOTE =
  "A selection of 4★ and 5★ reviews from Google, shown as written with each reviewer's name. Google shares only a few reviews per outlet with websites, so these are not all of our reviews; the full list, including lower ratings, is on Google Maps.";
