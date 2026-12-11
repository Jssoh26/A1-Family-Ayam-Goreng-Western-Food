import { ExternalIcon, StarIcon } from "@/components/site/Icons";
import { GOOGLE_SELECTION_NOTE, GoogleReviewCard, OutletRating } from "@/components/site/GoogleReviews";
import { SectionHeading } from "@/components/site/SectionHeading";
import { getPublicGoogleReviews } from "@/lib/google-reviews";
import { getPublicOutlets, getPublicReviews, type PublicReview } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Customer Reviews",
  description: "Genuine, source-attributed reviews of A1 Family Ayam Goreng & Western Food from our customers.",
  path: "/reviews",
});

const SOURCE: Record<string, string> = { google: "Google review", facebook: "Facebook review", instagram: "Instagram", direct_testimonial: "Customer testimonial (shared with permission)" };

function ReviewCard({ r }: { r: PublicReview }) {
  return (
    <li className="flex flex-col rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
      {r.rating && (
        <p className="flex text-yolk-deep" aria-label={`${r.rating} out of 5 stars`}>
          {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} filled={i < r.rating!} />)}
        </p>
      )}
      <blockquote className="mt-3 flex-1 whitespace-pre-line text-ink">&ldquo;{r.content}&rdquo;</blockquote>
      <footer className="mt-4 text-sm">
        <p className="font-semibold">{r.reviewerName ?? "Customer"}</p>
        <p className="text-xs text-muted">{SOURCE[r.source] ?? r.source}{r.reviewDate ? ` · ${r.reviewDate}` : ""}</p>
        {r.sourceUrl && (
          <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-leaf-deep hover:underline">
            View original <ExternalIcon />
          </a>
        )}
      </footer>
    </li>
  );
}

export default async function ReviewsPage() {
  const [reviews, outlets] = await Promise.all([getPublicReviews(), getPublicOutlets()]);
  const google = await getPublicGoogleReviews(outlets);
  const groups = [
    ...outlets.map((o) => ({ key: o.id, title: o.name, googleUrl: o.googleBusinessUrl, list: reviews.filter((r) => r.outletId === o.id) })),
    { key: "general", title: outlets.length ? "Other reviews" : "Reviews", googleUrl: null, list: reviews.filter((r) => !r.outletId || !outlets.some((o) => o.id === r.outletId)) },
  ].filter((g) => g.list.length || g.googleUrl);
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <SectionHeading eyebrow="Reviews" title="What customers say">
        We only publish genuine reviews, unedited, with a link to the original wherever one exists.
      </SectionHeading>
      {google && google.length > 0 ? (
        <section className="mt-12" aria-labelledby="rv-google">
          <h2 id="rv-google" className="font-display text-3xl font-bold">From Google</h2>
          <p className="mt-2 max-w-3xl text-sm text-muted">{GOOGLE_SELECTION_NOTE}</p>
          {google.map((g) => (
            <div key={g.outletId} className="mt-8">
              <h3 className="font-display text-2xl font-bold">{g.outletName}</h3>
              <div className="mt-1"><OutletRating g={g} /></div>
              {g.reviews.length ? (
                <ul className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {g.reviews.map((r, i) => <GoogleReviewCard key={r.name} r={r} outletName={g.outletName} delay={i * 80} />)}
                </ul>
              ) : <p className="mt-3 text-muted">No 4★ or 5★ reviews among those Google shared with us right now — see Google Maps for all reviews.</p>}
            </div>
          ))}
        </section>
      ) : (
        <p className="mt-8 max-w-3xl rounded-2xl border border-dashed border-line bg-paper px-5 py-4 text-sm text-muted">
          Live Google reviews will appear here once our Google connection is set up.
          {outlets.some((o) => o.googleBusinessUrl) ? " In the meantime, you can read them on Google Maps:" : ""}
          {outlets.filter((o) => o.googleBusinessUrl).map((o) => (
            <a key={o.id} href={o.googleBusinessUrl!} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold text-leaf-deep hover:underline">{o.name} <ExternalIcon /></a>
          ))}
        </p>
      )}

      {groups.length === 0 ? (
        <p className="mt-10 max-w-xl rounded-2xl border border-line bg-paper p-6 text-muted">
          {google?.length ? "Other verified reviews and testimonials will appear here." : "Verified reviews will appear here soon. We don't publish reviews until we've confirmed their source."}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="mt-12" aria-labelledby={`rv-${g.key}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id={`rv-${g.key}`} className="font-display text-2xl font-bold">{g.title}</h2>
              {g.googleUrl && (
                <a href={g.googleUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep hover:underline">
                  Read &amp; write reviews on Google <ExternalIcon />
                </a>
              )}
            </div>
            {g.list.length ? <ul className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{g.list.map((r) => <ReviewCard key={r.id} r={r} />)}</ul> : <p className="mt-3 text-muted">No verified reviews published for this outlet yet.</p>}
          </section>
        ))
      )}
    </div>
  );
}
