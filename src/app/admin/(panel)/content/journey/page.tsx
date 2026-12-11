import Image from "next/image";
import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { JourneyForm } from "@/components/admin/JourneyPressForms";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { JOURNEY_STATES, journeyFilters } from "@/lib/lists/journey";
import { mediaSrc } from "@/lib/press-date";
import { journeyBulkAction, saveTimelineAction } from "../actions";

export const metadata = { title: "Our Journey" };

const BULK: BulkOp[] = [
  { op: "publish", label: "Publish", confirm: { title: "Show these entries on the website?", description: "Only entries marked verified are published; the rest are skipped.", confirmLabel: "Publish" } },
  { op: "hide", label: "Hide", confirm: { title: "Hide these entries from the website?", confirmLabel: "Hide" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these journey entries?", description: "Their photos are deleted too. This can't be undone.", confirmLabel: "Delete" } },
];

export default async function JourneyAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("content.manage");
  const sp = await searchParams;
  const sql = db();
  const f = journeyFilters(sql, sp);
  const [{ total }] = await sql`select count(*)::int as total from app.timeline_entries t where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/content/journey");
  const rows = await sql`select t.id, t.year, t.date_label, t.title, t.is_verified, t.is_published, t.image_path, t.image_alt, t.source_label
                           from app.timeline_entries t where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Our Journey" back={{ href: "/admin/content", label: "Website content" }}
        description="The dated story on the Our Story page and home page. Only verified facts can be published, and only real photographs can be attached." />
      <AdminList create={{ label: "New entry", title: "Add a journey entry", form: <JourneyForm action={saveTimelineAction} /> }}
        toolbar={<><SearchBox placeholder="Title, text or year" /><FilterSelect name="state" label="Show" options={JOURNEY_STATES} /><ClearFilters keys={["q", "state"]} /></>}>
        <DataTable noun="entry" info={info} action={journeyBulkAction} bulk={BULK} rowDelete={BULK[2]}
          columns={[{ label: "Year", sort: "year" }, { label: "Photo" }, { label: "Title", sort: "title" }, { label: "Source" }, { label: "Status" }]}
          rows={rows.map((t) => ({
            id: t.id as string, label: `${t.year} — ${t.title}`, editHref: `/admin/content/journey/${t.id}`, muted: !t.is_published,
            cells: cells(
              <><span className="font-display text-lg font-bold">{String(t.year)}</span>{t.date_label ? <span className="block text-xs text-muted">{t.date_label as string}</span> : null}</>,
              t.image_path ? <Image src={mediaSrc(t.image_path as string)} alt={(t.image_alt as string) ?? ""} width={64} height={44} className="h-11 w-16 rounded object-cover" unoptimized /> : <span className="text-xs text-muted">None</span>,
              <Link href={`/admin/content/journey/${t.id}`} className="font-semibold text-leaf-deep hover:underline">{t.title as string}</Link>,
              (t.source_label as string) ?? <span className="text-xs text-muted">—</span>,
              <span className="flex flex-wrap gap-1">{t.is_published ? <Badge tone="green">on website</Badge> : <Badge>hidden</Badge>}{!t.is_verified && <Badge tone="yellow">unverified</Badge>}</span>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
