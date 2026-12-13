import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { SupplierForm } from "@/components/admin/ReferenceForms";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { simpleFilters } from "@/lib/lists/simple";
import { saveSupplierAction, supplierBulkAction } from "../actions";

export const metadata = { title: "Suppliers" };

const BULK: BulkOp[] = [
  { op: "deactivate", label: "Deactivate", confirm: { title: "Deactivate these suppliers?", description: "They are no longer offered for new expenses. Past expenses keep their supplier.", confirmLabel: "Deactivate" } },
  { op: "activate", label: "Re-activate", confirm: { title: "Re-activate these suppliers?", confirmLabel: "Re-activate" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these suppliers?", description: "Only suppliers with no expenses are deleted; the rest are kept (deactivate them instead).", confirmLabel: "Delete" } },
];

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("expenses.manage");
  const sp = await searchParams;
  const sql = db();
  const f = simpleFilters(sql, sp, "x");
  const [{ total }] = await sql`select count(*)::int as total from app.suppliers x where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/expenses/suppliers");
  const rows = await sql`select x.*, (select count(*) from app.expenses e where e.supplier_id = x.id)::int as used
                           from app.suppliers x where ${f.where} order by x.name limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Suppliers" back={{ href: "/admin/expenses", label: "Expenses" }} description="Suppliers you buy ingredients, packaging and equipment from."
        actions={<Link className={button("light", "sm")} href="/admin/expenses/categories">Expense categories</Link>} />
      <AdminList create={{ label: "New supplier", title: "Add a supplier", form: <SupplierForm action={saveSupplierAction} /> }}
        toolbar={<><SearchBox placeholder="Supplier name" /><FilterSelect name="state" label="Status" options={[{ value: "active", label: "Active" }, { value: "hidden", label: "Inactive" }]} /><ClearFilters keys={["q", "state"]} /></>}>
        <DataTable noun="supplier" info={info} action={supplierBulkAction} bulk={BULK} rowDelete={BULK[2]}
          empty={f.q ? `No suppliers match “${f.q}”.` : "No suppliers yet."}
          columns={[{ label: "Name" }, { label: "Contact" }, { label: "Phone" }, { label: "Email" }, { label: "Expenses" }, { label: "Status" }]}
          rows={rows.map((x) => ({
            id: x.id as string, label: x.name as string, editHref: `/admin/expenses/suppliers/${x.id}`, deletable: (x.used as number) === 0, deleteDisabled: (x.used as number) > 0 ? "Used by expenses, so it can't be deleted. You can deactivate it instead." : undefined, muted: !x.is_active,
            cells: cells(
              <Link href={`/admin/expenses/suppliers/${x.id}`} className="font-semibold text-leaf-deep hover:underline">{x.name as string}</Link>,
              (x.contact as string) ?? "—", (x.phone as string) ?? "—", (x.email as string) ?? "—", String(x.used),
              x.is_active ? <Badge tone="green">active</Badge> : <Badge>inactive</Badge>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
