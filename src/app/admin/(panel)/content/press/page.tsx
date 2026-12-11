import Image from "next/image";
import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { PressForm } from "@/components/admin/JourneyPressForms";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { pressFilters } from "@/lib/lists/journey";
import { formatPressDate, mediaSrc, type DatePrecision } from "@/lib/press-date";
import { pressBulkAction, saveMediaAction } from "../actions";

export const metadata = { title: "Featured in" };

const BULK: BulkOp[] = [
  { op: "publish", label: "Publish", confirm: { title: "Show these features on the website?", confirmLabel: "Publish" } },
  { op: "hide", label: "Hide", confirm: { title: "Hide these features from the website?", confirmLabel: "Hide" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these features?", description: "Uploaded logos and thumbnails are deleted too. This can't be undone.", confirmLabel: "Delete" } },
];

export default async function PressAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("content.manage");
  const sp = await searchParams;
  const sql = db();
  const f = pressFilters(sql, sp);
  const [{ total }] = await sql`select count(*)::int as total from app.media_features m where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/content/press");
  const rows = await sql`select m.id, m.publication, m.title, m.url, m.published_on::text as published_on, m.date_precision, m.date_verified, m.is_published,
                                m.logo_path, m.logo_alt, m.thumbnail_path
                           from app.media_features m where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Featured in" back={{ href: "/admin/content", label: "Website content" }}
        description="Articles and blogs that have written about the stall. Titles must match the article; dates show only once you've checked them." />
      <AdminList create={{ label: "New feature", title: "Add an article", form: <PressForm action={saveMediaAction} /> }}
        toolbar={<><SearchBox placeholder="Publication or title" /><FilterSelect name="state" label="Shown" options={[{ value: "published", label: "On website" }, { value: "hidden", label: "Hidden" }]} /><ClearFilters keys={["q", "state"]} /></>}>
        <DataTable noun="feature" info={info} action={pressBulkAction} bulk={BULK} rowDelete={BULK[2]}
          columns={[{ label: "Publication", sort: "publication" }, { label: "Article" }, { label: "Date", sort: "date" }, { label: "Images" }, { label: "Status" }]}
          rows={rows.map((m) => {
            const date = formatPressDate(m.published_on as string | null, m.date_precision as DatePrecision);
            return {
              id: m.id as string, label: `${m.publication} — ${m.title}`, editHref: `/admin/content/press/${m.id}`, muted: !m.is_published,
              cells: cells(
                m.logo_path ? <Image src={mediaSrc(m.logo_path as string)} alt={(m.logo_alt as string) ?? ""} width={96} height={36} className="h-8 w-auto max-w-28 object-contain" unoptimized />
                  : <span className="font-semibold">{m.publication as string}</span>,
                <><Link href={`/admin/content/press/${m.id}`} className="font-semibold text-leaf-deep hover:underline">{m.title as string}</Link>
                  <a href={m.url as string} target="_blank" rel="noopener noreferrer" className="block max-w-xs truncate text-xs text-muted underline">{m.url as string}</a></>,
                date ? <span>{date} {!m.date_verified && <Badge tone="yellow">unverified</Badge>}</span> : <span className="text-xs text-muted">—</span>,
                <span className="text-xs text-muted">{[m.logo_path && "logo", m.thumbnail_path && "thumbnail"].filter(Boolean).join(", ") || "—"}</span>,
                m.is_published ? <Badge tone="green">on website</Badge> : <Badge>hidden</Badge>,
              ),
            };
          })} />
      </AdminList>
    </>
  );
}
