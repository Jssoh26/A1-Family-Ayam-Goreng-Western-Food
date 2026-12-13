import Link from "next/link";
import { MenuItemForm } from "@/components/admin/MenuItemForm";
import { PageHeader } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { cells } from "@/components/admin/list/cells";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { menuFilters } from "@/lib/lists/menu";
import { menuCategoryOptions } from "@/lib/menu-admin";
import { formatSGD } from "@/lib/money";
import { createMenuItemAction, menuBulkAction } from "./actions";

export const metadata = { title: "Menu" };

const BULK: BulkOp[] = [
  { op: "publish", label: "Publish", confirm: { title: "Publish these items?", description: "They appear on the public menu straight away.", confirmLabel: "Publish" } },
  { op: "draft", label: "Unpublish", confirm: { title: "Unpublish these items?", description: "They are hidden from the website but kept here as drafts.", confirmLabel: "Unpublish" } },
  { op: "available", label: "Available", confirm: { title: "Mark these items available?", confirmLabel: "Mark available" } },
  { op: "unavailable", label: "Sold out", confirm: { title: "Mark these items unavailable?", description: "The website shows them as currently unavailable.", confirmLabel: "Mark unavailable" } },
  { op: "feature", label: "Feature", confirm: { title: "Feature these items on the home page?", confirmLabel: "Feature" } },
  { op: "unfeature", label: "Unfeature", confirm: { title: "Stop featuring these items?", confirmLabel: "Unfeature" } },
  { op: "archive", label: "Archive", tone: "danger", confirm: { title: "Archive these items?", description: "Archived items are hidden from the website and pickers. Past sales and price history are kept, and you can restore an item by publishing it again.", confirmLabel: "Archive" } },
];
const ARCHIVE = BULK[BULK.length - 1];

export default async function MenuAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("menu.view");
  const sp = await searchParams;
  const costs = s.permissions.has("menu.costs");
  const canManage = s.permissions.has("menu.manage");
  const sql = db();
  const f = menuFilters(sql, sp);
  const [[{ total, unverified }], categories] = await Promise.all([
    sql`select count(*)::int as total, count(*) filter (where m.needs_verification)::int as unverified from app.menu_items m where ${f.where}`,
    menuCategoryOptions(),
  ]);
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/menu");
  const rows = await sql`
    select m.id, m.name, m.name_zh, m.price::text as price, m.promo_price::text as promo_price, m.current_cost::text as cost, m.cost_is_estimate,
           m.status, m.is_available, m.is_featured, m.needs_verification, c.name as category,
           (select count(*) from app.menu_item_images i where i.menu_item_id = m.id)::int as images
      from app.menu_items m join app.menu_categories c on c.id = m.category_id
     where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;

  return (
    <>
      <PageHeader title="Menu" description="The website menu is built from these records. Price changes are logged in price history and never change past sales."
        actions={canManage ? <><Link className={button("light", "sm")} href="/admin/menu/photos">Photo library</Link><Link className={button("light", "sm")} href="/admin/menu/import">Import from Google</Link><Link className={button("light", "sm")} href="/admin/menu/categories">Categories</Link></> : null} />
      {(unverified as number) > 0 && (
        <p className="mb-4 rounded-xl bg-yolk/20 px-4 py-3 text-sm">{unverified as number} item(s) in this list are marked <strong>needs verification</strong>. They were transcribed from the menu-board photos, so the owner needs to confirm names and prices.</p>
      )}
      <AdminList
        create={canManage ? { label: "New menu item", title: "Add a menu item", form: <MenuItemForm action={createMenuItemAction} categories={categories} isNew /> } : undefined}
        toolbar={<>
          <SearchBox placeholder="Name, Chinese name or slug" />
          <FilterSelect name="status" label="Status" allLabel="Current (not archived)" options={[
            { value: "published", label: "Published" }, { value: "draft", label: "Draft" }, { value: "archived", label: "Archived" }, { value: "all", label: "Everything" }]} />
          <FilterSelect name="category" label="Category" options={categories} />
          <FilterSelect name="flag" label="Flag" allLabel="Any" options={[
            { value: "verify", label: "Needs verification" }, { value: "unavailable", label: "Unavailable" }, { value: "featured", label: "Featured" }, { value: "no_photo", label: "No photo" }]} />
          <ClearFilters keys={["q", "status", "category", "flag", "sort", "dir"]} />
        </>}
      >
        <DataTable
          noun="item"
          info={info}
          action={canManage ? menuBulkAction : undefined}
          bulk={canManage ? BULK : []}
          rowDelete={ARCHIVE} deleteDenied="Your role can't archive menu items. Ask an administrator."
          empty={f.q ? `No items match “${f.q}”.` : "No items match these filters."}
          columns={[{ label: "Item", sort: "name" }, { label: "Category", sort: "category" }, { label: "Price", sort: "price" }, ...(costs ? [{ label: "Cost" }] : []), { label: "Status" }, { label: "Flags" }]}
          rows={rows.map((r) => ({
            id: r.id as string,
            label: r.name as string,
            editHref: `/admin/menu/${r.id}`,
            muted: r.status === "archived",
            deletable: r.status !== "archived", deleteDisabled: r.status === "archived" ? "Already archived. Open it to restore." : undefined,
            cells: cells(
              <><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/menu/${r.id}`}>{r.name as string}</Link>
                {r.name_zh ? <span className="block text-xs text-muted">{r.name_zh as string}</span> : null}</>,
              r.category as string,
              <span className="tabular-nums">{r.price ? formatSGD(r.price as string) : <Badge tone="yellow">not set</Badge>}
                {r.promo_price ? <span className="block text-xs text-leaf-deep">promo {formatSGD(r.promo_price as string)}</span> : null}</span>,
              ...(costs ? [<span key="cost" className="tabular-nums">{r.cost ? <>{formatSGD(r.cost as string)}{r.cost_is_estimate ? <span className="block text-xs text-muted">estimate</span> : null}</> : <Badge tone="yellow">unknown</Badge>}</span>] : []),
              <StatusBadge status={r.status as string} />,
              <span className="flex flex-wrap gap-1">
                {!r.is_available && <Badge tone="red">unavailable</Badge>}
                {r.is_featured && <Badge tone="blue">featured</Badge>}
                {r.needs_verification && <Badge tone="yellow">verify</Badge>}
                {(r.images as number) === 0 && <Badge>no photo</Badge>}
              </span>,
            ),
          }))}
        />
      </AdminList>
    </>
  );
}
