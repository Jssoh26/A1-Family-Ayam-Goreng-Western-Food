import Link from "next/link";
import { OutletForm } from "@/components/admin/OutletForm";
import { PageHeader } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { StatusBadge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { outletFilters } from "@/lib/lists/outlets";
import { outletBulkAction, saveOutletAction } from "./actions";

export const metadata = { title: "Outlets" };

const BULK: BulkOp[] = [
  { op: "inactive", label: "Hide from website", confirm: { title: "Hide these outlets from the website?", description: "They are marked inactive. Their records and history are kept.", confirmLabel: "Hide" } },
  { op: "pending", label: "Needs verification", confirm: { title: "Mark these outlets as needing verification?", description: "They are hidden from the website until the owner confirms the details again.", confirmLabel: "Mark" } },
  { op: "archive", label: "Archive", tone: "danger", confirm: { title: "Archive these outlets?", description: "Archived outlets are hidden everywhere except reports. Past sales and expenses keep their outlet. You can restore one by editing it.", confirmLabel: "Archive" } },
];

export default async function OutletsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("outlets.manage");
  const sp = await searchParams;
  const sql = db();
  const f = outletFilters(sql, sp);
  const [{ total }] = await sql`select count(*)::int as total from app.outlets o where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/outlets");
  const rows = await sql`select o.*, u.full_name as verifier from app.outlets o left join app.users u on u.id = o.verified_by
                          where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Outlets" description="Only outlets marked Active appear on the website. Making an outlet active needs the owner's confirmation of its address and hours."
        actions={<Link href="/admin/outlets/holidays" className="inline-flex min-h-10 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-leaf">Public holidays</Link>} />
      <AdminList
        create={{ label: "New outlet", title: "Add an outlet", form: <OutletForm action={saveOutletAction} /> }}
        toolbar={<>
          <SearchBox placeholder="Name, address or postal code" />
          <FilterSelect name="status" label="Status" allLabel="Current (not archived)" options={[
            { value: "active", label: "Active" }, { value: "pending_verification", label: "Pending verification" }, { value: "inactive", label: "Inactive" },
            { value: "archived", label: "Archived" }, { value: "all", label: "Everything" }]} />
          <ClearFilters keys={["q", "status", "sort", "dir"]} />
        </>}
      >
        <DataTable noun="outlet" info={info} action={outletBulkAction} bulk={BULK} rowDelete={BULK[2]}
          columns={[{ label: "Outlet", sort: "name" }, { label: "Address" }, { label: "Status", sort: "status" }, { label: "Verified" }]}
          rows={rows.map((o) => ({
            id: o.id as string, label: o.name as string, editHref: `/admin/outlets/${o.id}`, deletable: o.status !== "archived", deleteDisabled: o.status === "archived" ? "Already archived. Open it to restore." : undefined, muted: o.status === "archived",
            cells: cells(
              <><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/outlets/${o.id}`}>{o.name as string}</Link>
                {o.coffeeshop_name ? <span className="block text-xs text-muted">{o.coffeeshop_name as string}</span> : null}</>,
              [o.address_line, o.unit_no, o.postal_code ? `Singapore ${o.postal_code}` : null].filter(Boolean).join(", ") || "—",
              <StatusBadge status={o.status as string} />,
              o.verified_at ? `${fmtDate(o.verified_at as Date)} · ${(o.verifier as string) ?? ""}` : "—",
            ),
          }))} />
      </AdminList>
    </>
  );
}
