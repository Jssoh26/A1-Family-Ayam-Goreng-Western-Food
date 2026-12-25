import { ExternalIcon, StarIcon } from "@/components/site/Icons";
import { Reveal } from "@/components/site/Reveal";
import { GoogleReviewCard, OutletRating } from "@/components/site/GoogleReviews";
import { EmptyState } from "@/components/site/EmptyState";
import { PageHeader } from "@/components/site/PageHeader";
import { splitSentences } from "@/components/site/Sentences";
import { getPublicGoogleReviews } from "@/lib/google-reviews";
import { getPublicOutlets, getPublicReviews, type PublicReview } from "@/lib/public-data";
import { fmt, type Messages } from "@/i18n/messages";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.reviews.metaTitle, description: t.reviews.metaDescription, path: "/reviews", locale });
}

// Review text is shown exactly as the customer wrote it (lang="" lets the
// browser treat it as unknown language rather than the page's language).
function ReviewCard({ r, rv, stars, index }: { r: PublicReview; rv: Messages["reviews"]; stars: string; index: number }) {
  return (
    <Reveal as="li" index={index} cols={3} className="flex flex-col rounded-2xl bg-paper p-6 shadow-[var(--shadow-card)]">
      {r.rating && (
        <p data-stars className="flex text-yolk-deep" aria-label={fmt(stars, { n: r.rating })}>
          {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} filled={i < r.rating!} />)}
        </p>
      )}
      <blockquote lang="" className="mt-3 flex-1 whitespace-pre-line text-ink">&ldquo;{r.content}&rdquo;</blockquote>
      <footer className="mt-4 text-sm">
        <p className="font-semibold">{r.reviewerName ?? rv.customer}</p>
        <p className="text-xs text-muted">{rv.source[r.source] ?? r.source}{r.reviewDate ? ` · ${r.reviewDate}` : ""}</p>
        {r.sourceUrl && (
          <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-leaf-deep hover:underline">
            {rv.viewOriginal} <ExternalIcon />
          </a>
        )}
      </footer>
    </Reveal>
  );
}

export default async function ReviewsPage({ params }: LangProps) {
  const { t } = i18nFor(await pageLocale(params));
  const rv = t.reviews;
  const [reviews, outlets] = await Promise.all([getPublicReviews(), getPublicOutlets()]);
  const google = await getPublicGoogleReviews(outlets);
  const groups = [
    ...outlets.map((o) => ({ key: o.id, title: o.name, googleUrl: o.googleBusinessUrl, list: reviews.filter((r) => r.outletId === o.id) })),
    { key: "general", title: outlets.length ? rv.other : rv.reviews, googleUrl: null, list: reviews.filter((r) => !r.outletId || !outlets.some((o) => o.id === r.outletId)) },
  ].filter((g) => g.list.length || g.googleUrl);
  const hasGoogle = !!google?.length;
  const onMaps = outlets.filter((o) => o.googleBusinessUrl);
  // Shown until the Google connection is set up: on its own above the other reviews, or inside the empty panel when there are none at all.
  const liveNote = hasGoogle ? null : (
    <p>
      {rv.liveSoon}
      {onMaps.length ? ` ${rv.readOnGoogleMaps}` : ""}
      {onMaps.map((o) => (
        <a key={o.id} href={o.googleBusinessUrl!} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold text-leaf-deep hover:underline">{o.name} <ExternalIcon /></a>
      ))}
    </p>
  );
  const [emptyTitle, ...emptyRest] = splitSentences(hasGoogle ? rv.otherSoon : rv.verifiedSoon);
  return (
    <>
      <PageHeader eyebrow={rv.eyebrow} title={rv.title}>
        {rv.intro}
        {rv.asWritten && <span className="mt-3 block text-sm">{rv.asWritten}</span>}
      </PageHeader>
      <div className="site-wrap space-y-12 pb-20 pt-8 sm:pt-12">
      {hasGoogle && (
        <section aria-labelledby="rv-google">
          <h2 id="rv-google" className="font-display text-3xl font-bold">{rv.fromGoogle}</h2>
          <p className="mt-2 max-w-3xl text-sm text-muted">{rv.selectionNote}</p>
          {google.map((g) => (
            <div key={g.outletId} className="mt-8">
              <h3 className="font-display text-2xl font-bold">{g.outletName}</h3>
              <div className="mt-1"><OutletRating g={g} /></div>
              {g.reviews.length ? (
                <ul className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {g.reviews.map((r, i) => <GoogleReviewCard key={r.name} r={r} outletName={g.outletName} index={i} />)}
                </ul>
              ) : <p className="mt-3 text-muted">{rv.noHigh}</p>}
            </div>
          ))}
        </section>
      )}

      {groups.length === 0 ? (
        <EmptyState title={emptyTitle}>
          {emptyRest.length > 0 && <p>{emptyRest.join(" ")}</p>}
          {liveNote}
        </EmptyState>
      ) : (
        <>
        {liveNote && <div className="rounded-2xl border border-line bg-paper px-5 py-4 text-sm text-muted">{liveNote}</div>}
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`rv-${g.key}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id={`rv-${g.key}`} className="font-display text-2xl font-bold">{g.title}</h2>
              {g.googleUrl && (
                <a href={g.googleUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-deep hover:underline">
                  {rv.readWrite} <ExternalIcon />
                </a>
              )}
            </div>
            {g.list.length ? <ul className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{g.list.map((r, i) => <ReviewCard key={r.id} r={r} rv={rv} stars={t.common.stars} index={i} />)}</ul> : <p className="mt-3 text-muted">{rv.noneForOutlet}</p>}
          </section>
        ))}
        </>
      )}
      </div>
    </>
  );
}
