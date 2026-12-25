import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { StatusBadge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { enquiryFilters } from "@/lib/lists/enquiries";
import { KEEP } from "@/lib/retention";
import { enquiryBulkAction } from "./actions";

export const metadata = { title: "Enquiries" };

const BULK: BulkOp[] = [
  { op: "in_progress", label: "In progress", confirm: { title: "Mark these enquiries as in progress?", confirmLabel: "Mark in progress" } },
  { op: "closed", label: "Close", confirm: { title: "Close these enquiries?", description: `They are deleted automatically in ${KEEP.enquiryYears} years.`, confirmLabel: "Close" } },
  { op: "spam", label: "Spam", confirm: { title: "Mark these enquiries as spam?", confirmLabel: "Mark as spam" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these enquiries permanently?", description: "The customer's message and contact details are erased. Use this for spam or when a customer asks for their data to be deleted. This can't be undone.", confirmLabel: "Delete permanently" } },
];

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("enquiries.view");
  const canManage = s.permissions.has("enquiries.manage");
  const sp = await searchParams;
  const sql = db();
  const f = enquiryFilters(sql, sp);
  const [{ total }] = await sql`select count(*)::int as total from app.customer_enquiries e where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/enquiries");
  const rows = await sql`select e.id, e.name, e.topic, e.status, e.created_at, left(e.message, 90) as preview from app.customer_enquiries e
                          where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Customer enquiries" description={`Messages from the website contact form. Personal data here is protected under the PDPA, so use it only to reply. An enquiry is deleted automatically ${KEEP.enquiryYears} years after its status was last updated, or after it arrived if it never was.`} />
      <AdminList toolbar={<>
        <SearchBox placeholder="Name, email or message" />
        <FilterSelect name="status" label="Status" options={[{ value: "new", label: "New" }, { value: "in_progress", label: "In progress" }, { value: "closed", label: "Closed" }, { value: "spam", label: "Spam" }]} />
        <ClearFilters keys={["q", "status", "sort", "dir"]} />
      </>}>
        <DataTable noun="enquiry" info={info} action={canManage ? enquiryBulkAction : undefined} bulk={canManage ? BULK : []} rowDelete={BULK[3]} deleteDenied="Your role can't delete enquiries. Ask an administrator."
          editLabel="Open" empty={f.q ? `No enquiries match “${f.q}”.` : "No enquiries."}
          columns={[{ label: "From", sort: "name" }, { label: "Topic" }, { label: "Message" }, { label: "Received", sort: "received" }, { label: "Status" }]}
          rows={rows.map((r) => ({
            id: r.id as string, label: `${r.name} (${r.topic})`, editHref: `/admin/enquiries/${r.id}`,
            cells: cells(
              <Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/enquiries/${r.id}`}>{r.name as string}</Link>,
              r.topic as string, <span className="text-muted">{r.preview as string}</span>, fmtDateTime(r.created_at as Date), <StatusBadge status={r.status as string} />,
            ),
          }))} />
      </AdminList>
    </>
  );
}
