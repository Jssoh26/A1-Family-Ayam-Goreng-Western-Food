import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { MenuCategoryForm } from "@/components/admin/ReferenceForms";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { simpleFilters } from "@/lib/lists/simple";
import { COURSE_LABEL, type Course } from "@/lib/popularity";
import { menuCategoryBulkAction, saveMenuCategoryAction } from "../actions";

export const metadata = { title: "Menu categories" };

const BULK: BulkOp[] = [
  { op: "hide", label: "Hide", confirm: { title: "Hide these categories from the website?", description: "Their items disappear from the public menu until shown again.", confirmLabel: "Hide" } },
  { op: "show", label: "Show", confirm: { title: "Show these categories on the website?", confirmLabel: "Show" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these categories?", description: "Only empty categories are deleted. Categories that still contain items are kept (hide them instead).", confirmLabel: "Delete" } },
];

export default async function MenuCategories({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("menu.manage");
  const sp = await searchParams;
  const sql = db();
  const f = simpleFilters(sql, sp, "c");
  const [{ total }] = await sql`select count(*)::int as total from app.menu_categories c where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/menu/categories");
  const rows = await sql`select c.*, (select count(*) from app.menu_items m where m.category_id = c.id)::int as n
                           from app.menu_categories c where ${f.where} order by c.display_order, c.name limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Menu categories" back={{ href: "/admin/menu", label: "Menu" }} description="Hidden categories don't appear on the website. Categories with items can't be deleted, only hidden." />
      <AdminList create={{ label: "New category", title: "Add a menu category", form: <MenuCategoryForm action={saveMenuCategoryAction} /> }}
        toolbar={<><SearchBox placeholder="Category name" /><FilterSelect name="state" label="Shown" options={[{ value: "active", label: "On website" }, { value: "hidden", label: "Hidden" }]} /><ClearFilters keys={["q", "state"]} /></>}>
        <DataTable noun="category" info={info} action={menuCategoryBulkAction} bulk={BULK} rowDelete={BULK[2]}
          columns={[{ label: "Name" }, { label: "Kind" }, { label: "Items" }, { label: "Order" }, { label: "Status" }]}
          rows={rows.map((c) => ({
            id: c.id as string, label: c.name as string, editHref: `/admin/menu/categories/${c.id}`, deletable: (c.n as number) === 0, deleteDisabled: (c.n as number) > 0 ? "Has menu items, so it can't be deleted. Move or archive them first, or hide the category." : undefined, muted: !c.is_active,
            cells: cells(
              <><Link href={`/admin/menu/categories/${c.id}`} className="font-semibold text-leaf-deep hover:underline">{c.name as string}</Link>
                {c.name_zh ? <span className="block text-xs text-muted">{c.name_zh as string}</span> : null}</>,
              <>{COURSE_LABEL[c.course as Course]}{c.rank_by_popularity ? <span className="block text-xs text-muted">most-viewed first</span> : null}</>,
              <Link href={`/admin/menu?category=${c.id}`} className="underline">{String(c.n)}</Link>, String(c.display_order),
              c.is_active ? <Badge tone="green">on website</Badge> : <Badge>hidden</Badge>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
