import Link from "next/link";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import { one, type SP } from "@/lib/admin-query";
import { fmtDateTime } from "@/lib/format";
import { getAdminGoogleReviews, MIN_RATING, REVIEWS_CACHE_SECONDS } from "@/lib/google-reviews";
import { moderateGoogleReviewAction, refreshGoogleReviewsAction } from "./actions";

export const metadata = { title: "Google reviews" };

const FILTERS = [
  { value: "", label: "All" }, { value: "shown", label: "On website" }, { value: "hidden", label: "Hidden by you" },
  { value: "featured", label: "Featured" }, { value: "low", label: `Under ${MIN_RATING}★ (never shown)` },
];

function ModButton({ outletId, name, op, label, danger }: { outletId: string; name: string; op: string; label: string; danger?: boolean }) {
  return (
    <ActionForm action={moderateGoogleReviewAction} hideSubmit className="space-y-0">
      <input type="hidden" name="outlet_id" value={outletId} /><input type="hidden" name="review_name" value={name} /><input type="hidden" name="op" value={op} />
      <button className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${danger ? "text-danger ring-danger/30 hover:bg-danger/10" : "text-ink ring-line hover:bg-cream-deep"}`}>{label}</button>
    </ActionForm>
  );
}

export default async function GoogleReviewsAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("reviews.manage");
  const sp = await searchParams;
  const show = one(sp, "show") ?? "";
  const outletFilter = one(sp, "outlet") ?? "";
  const { configured, outlets } = await getAdminGoogleReviews();
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(show ? { show } : {}), ...(outletFilter ? { outlet: outletFilter } : {}), ...patch });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    return `?${p}`;
  };
  return (
    <>
      <PageHeader title="Google reviews" back={{ href: "/admin/reviews", label: "Reviews" }}
        description={`Fetched live from Google's Places API for each outlet. Only reviews rated ${MIN_RATING}★ or more are shown on the website, per outlet, with the reviewer's name. Review text is not stored in our database; results are refreshed at most every ${REVIEWS_CACHE_SECONDS / 3600} hours.`} />

      {!configured && (
        <Panel className="mb-6" title="Pending configuration">
          <ol className="list-inside list-decimal space-y-1 text-sm">
            <li>In Google Cloud, enable <strong>Places API (New)</strong> and create an API key restricted to that API.</li>
            <li>Add it in Vercel as the environment variable <code>GOOGLE_PLACES_API_KEY</code> (server-only; never prefix it with NEXT_PUBLIC_), then redeploy.</li>
            <li>Add each outlet&apos;s <strong>Google Place ID</strong> on its <Link className="underline" href="/admin/outlets">outlet page</Link>.</li>
          </ol>
          <p className="mt-3 text-sm text-muted">Until then the website shows the reviews you add by hand on the Reviews page, and links to Google Maps where an outlet has a Google Business Profile link.</p>
        </Panel>
      )}

      {configured && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <ActionForm action={refreshGoogleReviewsAction} submitLabel="Refresh from Google now" className="flex flex-wrap items-center gap-3 space-y-0"><span /></ActionForm>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {FILTERS.map((f) => <Link key={f.value} href={qs({ show: f.value })} className={`rounded-full px-3 py-1 ring-1 ${show === f.value ? "bg-charcoal text-cream ring-charcoal" : "ring-line hover:bg-cream-deep"}`}>{f.label}</Link>)}
        <span className="mx-1 text-muted">·</span>
        {[{ id: "", name: "All outlets" }, ...outlets.map((o) => ({ id: o.outletId, name: o.outletName }))].map((o) => (
          <Link key={o.id} href={qs({ outlet: o.id })} className={`rounded-full px-3 py-1 ring-1 ${outletFilter === o.id ? "bg-charcoal text-cream ring-charcoal" : "ring-line hover:bg-cream-deep"}`}>{o.name}</Link>
        ))}
      </div>

      <div className="space-y-6">
        {outlets.filter((o) => !outletFilter || o.outletId === outletFilter).map((o) => {
          const reviews = (o.data?.reviews ?? []).map((r) => ({ r, m: o.moderation.get(r.name) ?? { hidden: false, featured: false } }))
            .filter(({ r, m }) => show === "" || (show === "shown" && r.rating >= MIN_RATING && !m.hidden) || (show === "hidden" && m.hidden)
              || (show === "featured" && m.featured) || (show === "low" && r.rating < MIN_RATING));
          return (
            <Panel key={o.outletId} title={o.outletName}>
              <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-muted">Place ID</dt><dd className="truncate">{o.placeId ?? <Badge tone="yellow">not set</Badge>}</dd></div>
                <div><dt className="text-muted">Last successful sync</dt><dd>{o.status?.lastSuccessAt ? fmtDateTime(o.status.lastSuccessAt) : "Never"}</dd></div>
                <div><dt className="text-muted">Last attempt</dt><dd>{o.status?.lastAttemptAt ? fmtDateTime(o.status.lastAttemptAt) : "—"}</dd></div>
                <div><dt className="text-muted">Google rating</dt><dd>{o.data?.rating != null ? `${o.data.rating.toFixed(1)} (${o.data.userRatingCount ?? "?"} ratings)` : "—"}</dd></div>
              </dl>
              {o.status?.lastError && <p className="mt-3 rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger">Last error: {o.status.lastError}</p>}
              {o.error && !o.status?.lastError && <p className="mt-3 rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger">{o.error}</p>}
              {o.data && (
                reviews.length ? (
                  <ul className="mt-4 divide-y divide-line">
                    {reviews.map(({ r, m }) => (
                      <li key={r.name} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{"★".repeat(r.rating)}<span className="text-muted">{"★".repeat(5 - r.rating)}</span> · {r.author.name} · <span className="font-normal text-muted">{r.relativeTime}</span></p>
                          <p className="mt-1 line-clamp-3 text-sm text-ink">{r.text}</p>
                          <p className="mt-1 flex flex-wrap gap-1">
                            {r.rating < MIN_RATING ? <Badge>under {MIN_RATING}★, never shown</Badge> : m.hidden ? <Badge tone="yellow">hidden</Badge> : <Badge tone="green">on website</Badge>}
                            {m.featured && <Badge tone="blue">featured</Badge>}
                          </p>
                        </div>
                        {r.rating >= MIN_RATING && (
                          <div className="flex shrink-0 flex-wrap gap-2">
                            {m.hidden ? <ModButton outletId={o.outletId} name={r.name} op="show" label="Show" /> : <ModButton outletId={o.outletId} name={r.name} op="hide" label="Hide" danger />}
                            {m.featured ? <ModButton outletId={o.outletId} name={r.name} op="unfeature" label="Unfeature" /> : <ModButton outletId={o.outletId} name={r.name} op="feature" label="Feature" />}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-4 text-sm text-muted">No reviews match this filter.</p>
              )}
            </Panel>
          );
        })}
      </div>
    </>
  );
}
