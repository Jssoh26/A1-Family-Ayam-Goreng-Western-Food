import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button, input } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { one, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { formatSGD } from "@/lib/money";

export const metadata = { title: "Menu" };

export default async function MenuAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("menu.view");
  const sp = await searchParams;
  const status = ["draft", "published", "archived"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const q = (one(sp, "q") ?? "").trim().slice(0, 60);
  const costs = s.permissions.has("menu.costs");
  const rows = await db()`
    select m.id, m.name, m.name_zh, m.slug, m.price::text as price, m.promo_price::text as promo_price, m.current_cost::text as cost, m.cost_is_estimate,
           m.status, m.is_available, m.is_featured, m.needs_verification, c.name as category,
           (select count(*) from app.menu_item_images i where i.menu_item_id = m.id)::int as images
      from app.menu_items m join app.menu_categories c on c.id = m.category_id
     where (${status}::text is null or m.status = ${status}::text) and (${q} = '' or m.name ilike ${"%" + q + "%"} or m.name_zh ilike ${"%" + q + "%"})
     order by c.display_order, m.display_order, m.name`;
  const unverified = rows.filter((r) => r.needs_verification).length;
  return (
    <>
      <PageHeader title="Menu" description="The website menu is built from these records. Price changes are logged in price history and never change past sales."
        actions={s.permissions.has("menu.manage") ? <>
          <Link className={button("light", "sm")} href="/admin/menu/categories">Categories</Link>
          <Link className={button("primary", "sm")} href="/admin/menu/new">Add item</Link>
        </> : null} />
      {unverified > 0 && <p className="mb-4 rounded-xl bg-yolk/20 px-4 py-3 text-sm">{unverified} item(s) are marked <strong>needs verification</strong> — they were transcribed from the menu-board photos and need the owner to confirm names and prices.</p>}
      <Panel>
        <form method="get" className="mb-3 flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-muted">Status
            <select name="status" defaultValue={status ?? ""} className={input + " mt-1 py-2"}>
              <option value="">All</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
            </select></label>
          <label className="text-xs font-semibold text-muted">Search<input name="q" defaultValue={q} className={input + " mt-1 py-2"} /></label>
          <button className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Filter</button>
        </form>
        <Table head={["Item", "Category", "Price", ...(costs ? ["Cost"] : []), "Status", "Flags"]}
          empty={rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">No items.</p> : null}>
          {rows.map((r) => (
            <tr key={r.id as string} className="hover:bg-cream/60">
              <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/menu/${r.id}`}>{r.name as string}</Link>
                {r.name_zh ? <span className="block text-xs text-muted">{r.name_zh as string}</span> : null}</td>
              <td className={td}>{r.category as string}</td>
              <td className={td + " tabular-nums"}>{r.price ? formatSGD(r.price as string) : <Badge tone="yellow">not set</Badge>}{r.promo_price ? <span className="block text-xs text-leaf-deep">promo {formatSGD(r.promo_price as string)}</span> : null}</td>
              {costs && <td className={td + " tabular-nums"}>{r.cost ? <>{formatSGD(r.cost as string)}{r.cost_is_estimate ? <span className="block text-xs text-muted">estimate</span> : null}</> : <Badge tone="yellow">unknown</Badge>}</td>}
              <td className={td}><StatusBadge status={r.status as string} /></td>
              <td className={td + " space-x-1"}>
                {!r.is_available && <Badge tone="red">unavailable</Badge>}
                {r.is_featured && <Badge tone="blue">featured</Badge>}
                {r.needs_verification && <Badge tone="yellow">verify</Badge>}
                {(r.images as number) === 0 && <Badge>no photo</Badge>}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
