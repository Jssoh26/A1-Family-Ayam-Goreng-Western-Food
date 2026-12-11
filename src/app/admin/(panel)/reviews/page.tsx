import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { REVIEW_SOURCES, ReviewForm } from "@/components/admin/ReviewForm";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { reviewFilters } from "@/lib/lists/reviews";
import { reviewBulkAction, saveReviewAction } from "./actions";

export const metadata = { title: "Reviews" };

const BULK: BulkOp[] = [
  { op: "publish", label: "Publish", confirm: { title: "Publish these reviews?", description: "Only reviews marked as checked against the original are published; others are skipped.", confirmLabel: "Publish" } },
  { op: "hide", label: "Hide", confirm: { title: "Hide these reviews from the website?", description: "They stay here and can be published again.", confirmLabel: "Hide" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these reviews?", description: "This removes our copy of the review. The original on Google or social media is not affected. This can't be undone.", confirmLabel: "Delete" } },
];

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("reviews.manage");
  const sp = await searchParams;
  const sql = db();
  const f = reviewFilters(sql, sp);
  const [[{ total }], outlets] = await Promise.all([sql`select count(*)::int as total from app.reviews r where ${f.where}`, outletOptions()]);
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/reviews");
  const rows = await sql`select r.*, o.name as outlet from app.reviews r left join app.outlets o on o.id = r.outlet_id
                          where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  const outletOpts = outlets.map((o) => ({ value: o.id, label: o.name }));
  const sourceLabel = (v: string) => REVIEW_SOURCES.find((x) => x.value === v)?.label.split(" (")[0] ?? v;
  return (
    <>
      <PageHeader title="Reviews" description="Add only genuine reviews: copy them exactly from the original source and include the link so anyone can verify them. Never write or edit reviews yourself. Reviews must be marked verified before they can be published." />
      <AdminList
        create={{ label: "Add review", title: "Add a genuine review", form: <ReviewForm action={saveReviewAction} outlets={outletOpts} /> }}
        toolbar={<>
          <SearchBox placeholder="Review text or reviewer" />
          <FilterSelect name="source" label="Source" options={REVIEW_SOURCES.map((x) => ({ value: x.value, label: x.label.split(" (")[0] }))} />
          <FilterSelect name="outlet" label="Outlet" options={outletOpts} />
          <FilterSelect name="rating" label="Rating" allLabel="Any" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: n === 5 ? "5 stars" : `${n}+ stars` }))} />
          <FilterSelect name="state" label="Shown" allLabel="Any" options={[{ value: "published", label: "Published" }, { value: "hidden", label: "Hidden" }, { value: "unverified", label: "Not yet verified" }]} />
          <ClearFilters keys={["q", "source", "outlet", "rating", "state", "sort", "dir"]} />
        </>}
      >
        <DataTable noun="review" info={info} action={reviewBulkAction} bulk={BULK} rowDelete={BULK[2]}
          empty={f.q ? `No reviews match “${f.q}”.` : "No reviews yet. Add genuine reviews copied from Google, Facebook or Instagram, with a link to the original."}
          columns={[{ label: "Review", className: "min-w-72" }, { label: "Rating", sort: "rating" }, { label: "Source" }, { label: "Outlet" }, { label: "Date", sort: "date" }, { label: "Status" }]}
          rows={rows.map((r) => ({
            id: r.id as string,
            label: `${sourceLabel(r.source as string)} review${r.reviewer_name ? ` by ${r.reviewer_name}` : ""}`,
            editHref: `/admin/reviews/${r.id}`,
            cells: cells(
              <><Link href={`/admin/reviews/${r.id}`} className="line-clamp-2 text-ink hover:underline">“{String(r.content)}”</Link>
                <span className="text-xs text-muted">{(r.reviewer_name as string) ?? "No name"}</span></>,
              r.rating ? <span aria-label={`${r.rating} out of 5`} className="whitespace-nowrap text-beak">{"★".repeat(r.rating as number)}<span className="text-line">{"★".repeat(5 - (r.rating as number))}</span></span> : "—",
              r.source_url ? <a href={r.source_url as string} target="_blank" rel="noopener noreferrer" className="text-leaf-deep underline">{sourceLabel(r.source as string)} ↗</a> : sourceLabel(r.source as string),
              (r.outlet as string) ?? "General",
              r.review_date ? fmtDate(r.review_date as Date) : "—",
              <span className="flex flex-wrap gap-1">{r.is_published ? <Badge tone="green">published</Badge> : <Badge>hidden</Badge>}{r.is_verified ? <Badge tone="blue">verified</Badge> : <Badge tone="yellow">unverified</Badge>}</span>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
