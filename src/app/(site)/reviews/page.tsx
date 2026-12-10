import { ExternalIcon, StarIcon } from "@/components/site/Icons";
import { SectionHeading } from "@/components/site/SectionHeading";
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
  const groups = [
    ...outlets.map((o) => ({ key: o.id, title: o.name, googleUrl: o.googleBusinessUrl, list: reviews.filter((r) => r.outletId === o.id) })),
    { key: "general", title: outlets.length ? "Other reviews" : "Reviews", googleUrl: null, list: reviews.filter((r) => !r.outletId || !outlets.some((o) => o.id === r.outletId)) },
  ].filter((g) => g.list.length || g.googleUrl);
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <SectionHeading eyebrow="Reviews" title="What customers say">
        We only publish genuine reviews, unedited, with a link to the original wherever one exists.
      </SectionHeading>
      {groups.length === 0 ? (
        <p className="mt-10 max-w-xl rounded-2xl border border-line bg-paper p-6 text-muted">
          Verified reviews will appear here soon. We don&apos;t publish reviews until we&apos;ve confirmed their source.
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
