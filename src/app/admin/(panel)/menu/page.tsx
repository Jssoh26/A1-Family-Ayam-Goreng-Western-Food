import Link from "next/link";
import { MenuItemForm } from "@/components/admin/MenuItemForm";
import { PageHeader } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { cells } from "@/components/admin/list/cells";
import { ClearFilters, FilterDate, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { menuFilters } from "@/lib/lists/menu";
import { menuCategoryOptions } from "@/lib/menu-admin";
import { formatSGD } from "@/lib/money";
import { one } from "@/lib/admin-query";
import { sgDateString } from "@/lib/periods";
import { COURSE_LABEL, POP_PERIOD_LABEL, POP_PERIODS, dishStats, getPublicPopularity, opensTrend, rankWithin, resolvePopPeriod, type Course } from "@/lib/popularity";
import { createMenuItemAction, menuBulkAction } from "./actions";
import { PopularityPanel } from "./PopularityPanel";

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
  // Popularity period for the stats columns and charts (default: last 30 days, like the homepage).
  const period = resolvePopPeriod(one(sp, "pop"), { from: one(sp, "pfrom"), to: one(sp, "pto") });
  const from = period.start ?? new Date("2000-01-01T00:00:00Z");
  const prev = period.previous ?? { start: new Date(0), end: new Date(0) };
  const [[{ total, unverified }], categories, allStats, trend, popular] = await Promise.all([
    sql`select count(*)::int as total, count(*) filter (where m.needs_verification)::int as unverified from app.menu_items m where ${f.where}`,
    menuCategoryOptions(),
    dishStats(sql, period.start, period.end, { includeArchived: f.status === "archived" || f.status === "all" }),
    opensTrend(sql, period, { categoryId: f.category, course: f.course as Course | null }),
    getPublicPopularity(),
  ]);
  // Rank within main dishes / side dishes for the period (dishes with no opens have no rank).
  const ranks = rankWithin(allStats, (d) => d.course);
  const onHome = new Map(popular.home.map((h) => [h.id, h.rank]));
  const panelStats = allStats.filter((d) => (!f.category || d.categoryId === f.category) && (!f.course || d.course === f.course)
    && (f.status === "all" || (f.status ? d.status === f.status : d.status !== "archived")));
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/menu");
  const rows = await sql`
    select m.id, m.name, m.name_zh, m.price::text as price, m.promo_price::text as promo_price, m.current_cost::text as cost, m.cost_is_estimate,
           m.status, m.is_available, m.is_featured, m.needs_verification, c.name as category,
           c.course, (select count(*) from app.menu_item_images i where i.menu_item_id = m.id)::int as images,
           coalesce(s.opens, 0)::int as opens, coalesce(s.visits, 0)::int as visits, s.last_opened, coalesce(p.opens, 0)::int as prev_opens
      from app.menu_items m join app.menu_categories c on c.id = m.category_id
      left join (select menu_item_id, count(*) as opens, count(distinct visitor_hash) as visits, max(opened_at) as last_opened
                   from app.menu_item_opens where opened_at >= ${from} and opened_at < ${period.end} group by menu_item_id) s on s.menu_item_id = m.id
      left join (select menu_item_id, count(*) as opens from app.menu_item_opens
                  where opened_at >= ${prev.start} and opened_at < ${prev.end} group by menu_item_id) p on p.menu_item_id = m.id
     where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  const prevLabel = period.key === "today" ? "yesterday" : period.key === "custom" ? "the previous period" : `the ${period.label.toLowerCase().replace("last ", "previous ")}`;

  return (
    <>
      <PageHeader title="Menu" description="The website menu is built from these records. Price changes are logged in price history and never change past sales."
        actions={canManage ? <><Link className={button("light", "sm")} href="/admin/menu/photos">Photo library</Link><Link className={button("light", "sm")} href="/admin/menu/import">Import from Google</Link><Link className={button("light", "sm")} href="/admin/menu/categories">Categories</Link></> : null} />
      {(unverified as number) > 0 && (
        <p className="mb-4 rounded-xl bg-yolk/20 px-4 py-3 text-sm">{unverified as number} item(s) in this list are marked <strong>needs verification</strong>. They were transcribed from the menu boards or the owner&apos;s dish photos, so the owner needs to confirm names and prices. Open an item to see what to check.</p>
      )}
      <PopularityPanel period={period} stats={panelStats} trend={trend} course={f.course as Course | null} sp={sp} homeCount={popular.home.length}
        categoryName={f.category ? categories.find((c) => c.value === f.category)?.label ?? null : null} />
      <AdminList
        create={canManage ? { label: "New menu item", title: "Add a menu item", form: <MenuItemForm action={createMenuItemAction} categories={categories} isNew /> } : undefined}
        toolbar={<>
          <SearchBox placeholder="Name, Chinese name or slug" />
          <FilterSelect name="status" label="Status" allLabel="Current (not archived)" options={[
            { value: "published", label: "Published" }, { value: "draft", label: "Draft" }, { value: "archived", label: "Archived" }, { value: "all", label: "Everything" }]} />
          <FilterSelect name="category" label="Category" options={categories} />
          <FilterSelect name="course" label="Main / side" options={[{ value: "main", label: "Main dishes" }, { value: "side", label: "Side dishes" }, { value: "drink", label: "Drinks" }]} />
          <FilterSelect name="pop" label="Popularity period" allLabel={POP_PERIOD_LABEL["30d"]}
            options={POP_PERIODS.filter((k) => k !== "30d").map((k) => ({ value: k, label: POP_PERIOD_LABEL[k] }))} />
          {period.key === "custom" && <><FilterDate name="pfrom" label="From" /><FilterDate name="pto" label="To" /></>}
          <FilterSelect name="flag" label="Flag" allLabel="Any" options={[
            { value: "verify", label: "Needs verification" }, { value: "unavailable", label: "Unavailable" }, { value: "featured", label: "Featured" }, { value: "no_photo", label: "No photo" }]} />
          <ClearFilters keys={["q", "status", "category", "course", "flag", "sort", "dir", "pop", "pfrom", "pto"]} />
        </>}
      >
        <DataTable
          noun="item"
          info={info}
          action={canManage ? menuBulkAction : undefined}
          bulk={canManage ? BULK : []}
          rowDelete={ARCHIVE} deleteDenied="Your role can't archive menu items. Ask an administrator."
          empty={f.q ? `No items match “${f.q}”.` : "No items match these filters."}
          columns={[{ label: "Item", sort: "name" }, { label: "Category", sort: "category" }, { label: "Price", sort: "price" }, ...(costs ? [{ label: "Cost" }] : []), { label: "Status" }, { label: "Opens", sort: "opens" }, { label: "Rank" }, { label: "Last opened" }, { label: "Flags" }]}
          rows={rows.map((r) => ({
            id: r.id as string,
            label: r.name as string,
            editHref: `/admin/menu/${r.id}`,
            muted: r.status === "archived",
            deletable: r.status !== "archived", deleteDisabled: r.status === "archived" ? "Already archived. Open it to restore." : undefined,
            cells: cells(
              <><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/menu/${r.id}`}>{r.name as string}</Link>
                {r.name_zh ? <span className="block text-xs text-muted">{r.name_zh as string}</span> : null}</>,
              <>{r.category as string}<span className="block text-xs text-muted">{COURSE_LABEL[r.course as Course]}</span></>,
              <span className="tabular-nums">{r.price ? formatSGD(r.price as string) : <Badge tone="yellow">not set</Badge>}
                {r.promo_price ? <span className="block text-xs text-leaf-deep">promo {formatSGD(r.promo_price as string)}</span> : null}</span>,
              ...(costs ? [<span key="cost" className="tabular-nums">{r.cost ? <>{formatSGD(r.cost as string)}{r.cost_is_estimate ? <span className="block text-xs text-muted">estimate</span> : null}</> : <Badge tone="yellow">unknown</Badge>}</span>] : []),
              <StatusBadge status={r.status as string} />,
              <span className="tabular-nums">
                <strong>{(r.opens as number).toLocaleString("en-SG")}</strong>
                <span className="block text-xs text-muted">{r.visits as number} visit{r.visits === 1 ? "" : "s"}</span>
                {period.previous && <Trend now={r.opens as number} before={r.prev_opens as number} label={prevLabel} />}
              </span>,
              <span>
                {ranks.get(r.id as string) ? <>#{ranks.get(r.id as string)} <span className="text-xs text-muted">{r.course === "side" ? "side" : r.course === "drink" ? "drink" : "main"}</span></> : <span className="text-muted">—</span>}
                {onHome.has(r.id as string) && <span className="mt-0.5 block"><Badge tone="green">homepage #{onHome.get(r.id as string)}</Badge></span>}
              </span>,
              <span className="text-xs">{r.last_opened ? sgDateString(r.last_opened as Date) : <span className="text-muted">never</span>}</span>,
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

/** Change in opens against the previous period of equal length ("+3"); hidden when unchanged. */
function Trend({ now, before, label }: { now: number; before: number; label: string }) {
  const d = now - before;
  if (d === 0) return null;
  return <span className={`block text-xs ${d > 0 ? "text-leaf-deep" : "text-muted"}`} title={`${before} opens in ${label}`}>{d > 0 ? "▲" : "▼"} {Math.abs(d)}</span>;
}
