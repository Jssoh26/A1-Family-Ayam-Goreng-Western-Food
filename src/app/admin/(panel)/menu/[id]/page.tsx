import Link from "next/link";
import { notFound } from "next/navigation";
import { MenuItemForm } from "@/components/admin/MenuItemForm";
import { LineChart } from "@/components/admin/Charts";
import { PageHeader, Panel, Stat, Table, td } from "@/components/admin/Page";
import { MIN_OPENS, MIN_VISITS, dishStats, opensTrend, rankWithin, resolvePopPeriod, type Course } from "@/lib/popularity";
import { sgDateString } from "@/lib/periods";
import { FoodImage } from "@/components/site/FoodImage";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Checkbox, Field } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { menuCategoryOptions } from "@/lib/menu-admin";
import { formatSGD } from "@/lib/money";
import { imageAction, outletAvailabilityAction, replaceMenuImageAction, updateCostAction, updateMenuImageAction, updateMenuItemAction, uploadMenuImageAction } from "../actions";
import { PhotoFileInput } from "@/components/admin/PhotoFileInput";
import { isBundledImage } from "@/lib/media-src";

export const metadata = { title: "Edit menu item" };

export default async function EditMenuItem({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const s = await requirePage("menu.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [item] = await sql`select m.*, m.price::text as price, m.promo_price::text as promo_price, m.current_cost::text as current_cost, c.name as category
                             from app.menu_items m join app.menu_categories c on c.id = m.category_id where m.id = ${id}`;
  if (!item) notFound();
  const manage = s.permissions.has("menu.manage");
  const costs = s.permissions.has("menu.costs");
  const [images, prices, costHist, outlets, cats] = await Promise.all([
    sql`select * from app.menu_item_images where menu_item_id = ${id} order by is_cover desc, display_order, created_at`,
    sql`select h.*, u.full_name from app.menu_item_price_history h left join app.users u on u.id = h.changed_by where menu_item_id = ${id} order by effective_from desc limit 50`,
    costs ? sql`select h.*, u.full_name from app.menu_item_cost_history h left join app.users u on u.id = h.changed_by where menu_item_id = ${id} order by effective_from desc limit 50` : Promise.resolve([]),
    sql`select o.id, o.name, coalesce(a.is_available, true) as available, a.price::text as outlet_price from app.outlets o
          left join app.outlet_menu_availability a on a.outlet_id = o.id and a.menu_item_id = ${id} where o.status <> 'archived' order by o.display_order`,
    menuCategoryOptions(),
  ]);
  const cover = images.find((i) => i.is_cover) ?? images[0];
  const sp = await searchParams;
  const saved = sp.saved;
  // Popularity of this dish: last 30 days, last 7 days and all time (Singapore dates).
  const pops = Object.fromEntries(await Promise.all((["7d", "30d", "all"] as const).map(async (k) => {
    const per = resolvePopPeriod(k);
    const all = await dishStats(sql, per.start, per.end, { includeArchived: true });
    const me = all.find((d) => d.id === id);
    return [k, { me, rank: rankWithin(all.filter((d) => d.status !== "archived"), (d) => d.course).get(id) ?? null }];
  })));
  const trend30 = await opensTrend(sql, resolvePopPeriod("30d"), { itemId: id });
  const course = (pops["30d"].me?.course ?? "main") as Course;
  return (
    <>
      <PageHeader title={item.name as string} back={{ href: "/admin/menu", label: "Menu" }}
        description={<><StatusBadge status={item.status as string} /> {item.needs_verification ? <Badge tone="yellow">needs verification</Badge> : null} · last updated {fmtDateTime(item.updated_at as Date)}</>}
        actions={item.status === "published" ? <Link className="text-sm font-semibold text-leaf-deep underline" href={`/menu/${item.slug}`} target="_blank">View on website ↗</Link> : null} />
      {saved && <p role="status" className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">{saved === "photo" ? "Photo added from the photo library. The website labels it as an illustrative photo." : "Item created."}</p>}
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {manage ? <Panel title="Details"><MenuItemForm action={updateMenuItemAction} item={item} categories={cats} /></Panel> : (
            <Panel title="Details"><p className="text-sm">{item.category as string} · {item.price ? formatSGD(item.price as string) : "Price not set"}</p><p className="mt-2 text-sm text-muted">{(item.description as string) ?? ""}</p></Panel>
          )}
          <Panel title="Price history">
            {prices.length === 0 ? <p className="text-sm text-muted">No price recorded yet.</p> : (
              <Table head={["From", "To", "Price", "Promo", "Changed by", "Reason"]}>
                {prices.map((p) => (
                  <tr key={p.id as string}><td className={td}>{fmtDateTime(p.effective_from as Date)}</td><td className={td}>{p.effective_to ? fmtDateTime(p.effective_to as Date) : "current"}</td>
                    <td className={td}>{formatSGD(p.price as string)}</td><td className={td}>{p.promo_price ? formatSGD(p.promo_price as string) : "—"}</td>
                    <td className={td}>{(p.full_name as string) ?? "—"}</td><td className={td}>{(p.reason as string) ?? "—"}</td></tr>
                ))}
              </Table>
            )}
          </Panel>
          {costs && (
            <Panel title="Cost per serving">
              <p className="mb-3 text-sm text-muted">Used to calculate cost of goods sold. Each sale stores the cost at the time of sale, so changing it here doesn&apos;t alter past profit figures.
                Current: <strong className="text-ink">{item.current_cost ? formatSGD(item.current_cost as string) : "unknown"}</strong>{item.cost_is_estimate && item.current_cost ? " (estimate)" : ""}</p>
              <ActionForm action={updateCostAction} submitLabel="Update cost" resetOnSuccess confirm="Update the cost? It applies to sales recorded from now on.">
                <input type="hidden" name="id" value={id} />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="New cost $" name="cost" inputMode="decimal" required />
                  <Field label="Source" name="source" maxLength={120} placeholder="e.g. recipe costing Dec 2026" className="sm:col-span-2" />
                </div>
                <Checkbox label="This is an estimate" name="is_estimate" defaultChecked />
              </ActionForm>
              {costHist.length > 0 && <div className="mt-4"><Table head={["From", "To", "Cost", "Estimate", "By", "Source"]}>
                {costHist.map((c) => (
                  <tr key={c.id as string}><td className={td}>{fmtDateTime(c.effective_from as Date)}</td><td className={td}>{c.effective_to ? fmtDateTime(c.effective_to as Date) : "current"}</td>
                    <td className={td}>{formatSGD(c.unit_cost as string)}</td><td className={td}>{c.is_estimate ? "yes" : "no"}</td><td className={td}>{(c.full_name as string) ?? "—"}</td><td className={td}>{(c.source as string) ?? "—"}</td></tr>
                ))}
              </Table></div>}
            </Panel>
          )}
        </div>
        <div className="space-y-6">
          <Panel title="Popularity">
            <div className="grid grid-cols-3 gap-2">
              {(["7d", "30d", "all"] as const).map((k) => (
                <Stat key={k} label={k === "7d" ? "Last 7 days" : k === "30d" ? "Last 30 days" : "All time"}
                  value={(pops[k].me?.opens ?? 0).toLocaleString("en-SG")}
                  sub={<>{pops[k].me?.visits ?? 0} visit{pops[k].me?.visits === 1 ? "" : "s"}<br />{pops[k].rank ? `#${pops[k].rank} among ${{ main: "main dishes", side: "side dishes", drink: "drinks" }[course]}` : "not ranked"}</>} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Last opened: {pops.all.me?.lastOpened ? sgDateString(pops.all.me.lastOpened) : "never"}. Opens count website visitors opening this dish; visits are different browser visits.</p>
            {(pops["30d"].me?.opens ?? 0) > 0 && <div className="mt-3"><LineChart format="count" height={180} title="Opens per day, last 30 days" labels={trend30.map((r) => r.bucket)} series={[{ name: "Opens", values: trend30.map((r) => r.total) }]} /></div>}
            <p className="mt-2 text-xs text-muted">Shown on the homepage only with at least {MIN_OPENS} opens from {MIN_VISITS}+ visits in the last 30 days.</p>
          </Panel>
          <Panel title="Website preview">
            <div className="overflow-hidden rounded-2xl border border-line">
              <FoodImage image={cover ? { path: cover.storage_path as string, alt: cover.alt_text as string, isRealPhoto: cover.is_real_photo as boolean } : null} name={item.name as string} className="aspect-[4/3]" sizes="22rem" />
              <div className="p-3">
                <p className="font-display text-lg font-bold">{item.name as string}</p>
                <p className="text-sm font-semibold">{item.price ? formatSGD(item.price as string) : "Ask at stall"}</p>
                {!item.is_available && <Badge tone="red">Unavailable today</Badge>}
              </div>
            </div>
          </Panel>
          <Panel title="Photos" actions={manage ? <Link href={`/admin/menu/photos?dish=${id}`} className="text-sm font-semibold text-leaf-deep hover:underline">Choose from photo library</Link> : undefined}>
            {images.length === 0 && <p className="mb-3 text-sm text-muted">No photos yet — the website shows a branded “photo coming soon” tile.</p>}
            {images.length > 1 && <p className="mb-3 text-xs text-muted">The website shows the cover photo.</p>}
            <ul className="space-y-4">
              {images.map((img) => {
                const iid = img.id as string;
                const bundled = isBundledImage(img.storage_path as string);
                return (
                  <li key={iid} className="flex gap-3 border-b border-line pb-4 last:border-0 last:pb-0">
                    <FoodImage image={{ path: img.storage_path as string, alt: img.alt_text as string, isRealPhoto: true }} name="" className="size-20 shrink-0 rounded-lg" sizes="80px" />
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="line-clamp-2 text-ink">{img.alt_text as string}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {img.is_cover ? <Badge tone="green">cover</Badge> : null}
                        {img.is_real_photo ? <Badge tone="blue">real photo</Badge> : <Badge>illustrative photo</Badge>}
                        {bundled && <Badge tone="yellow">photo library</Badge>}
                      </div>
                      {manage && (
                        <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-1">
                          {!img.is_cover && <ActionForm action={imageAction} hideSubmit className="space-y-0"><input type="hidden" name="image_id" value={iid} /><input type="hidden" name="op" value="cover" /><button className="font-semibold text-leaf-deep hover:underline">Make cover</button></ActionForm>}
                          <details className="group/d w-full order-last">
                            <summary className="cursor-pointer font-semibold text-leaf-deep hover:underline">Edit details</summary>
                            <ActionForm action={updateMenuImageAction} submitLabel="Save details" className="mt-2 space-y-3 rounded-xl bg-cream/50 p-3">
                              <input type="hidden" name="image_id" value={iid} />
                              <Field label="Alt text" name="alt_text" id={`alt-${iid}`} required maxLength={200} defaultValue={img.alt_text as string} hint="Describe what the photo shows, for screen-reader users." />
                              <Checkbox label="This is a real photo of our dish" name="is_real_photo" id={`real-${iid}`} defaultChecked={img.is_real_photo as boolean} hint="Untick for menu-board or sample pictures. The website then labels it “Illustrative photo”." />
                            </ActionForm>
                          </details>
                          <details className="w-full order-last">
                            <summary className="cursor-pointer font-semibold text-leaf-deep hover:underline">Replace file</summary>
                            <ActionForm action={replaceMenuImageAction} submitLabel="Replace photo" className="mt-2 space-y-3 rounded-xl bg-cream/50 p-3">
                              <input type="hidden" name="image_id" value={iid} />
                              <PhotoFileInput id={`replace-${iid}`} label="New photo" />
                              <p className="text-muted">The current photo stays until the new one has uploaded. Alt text, label and cover stay the same.</p>
                            </ActionForm>
                          </details>
                          <ActionForm action={imageAction} hideSubmit className="space-y-0" confirm={{ title: "Remove this photo from the dish?", description: bundled ? "The photo stays in the photo library." : "The uploaded file is deleted.", confirmLabel: "Remove", tone: "danger" }}><input type="hidden" name="image_id" value={iid} /><input type="hidden" name="op" value="delete" /><button className="font-semibold text-danger hover:underline">Remove</button></ActionForm>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {manage && (
              <ActionForm action={uploadMenuImageAction} submitLabel="Upload photo" resetOnSuccess className="mt-4 border-t border-line pt-4">
                <input type="hidden" name="id" value={id} />
                <PhotoFileInput id="new-photo" label="Add a photo" />
                <Field label="Alt text" name="alt_text" required maxLength={200} placeholder="e.g. Chicken chop with fries and coleslaw" hint="Describe what the photo shows, for screen-reader users." />
                <Checkbox label="This is a real photo of our dish" name="is_real_photo" defaultChecked hint="Untick for menu-board or sample pictures. The website then labels it “Illustrative photo”." />
              </ActionForm>
            )}
          </Panel>
          {manage && outlets.length > 0 && (
            <Panel title="Outlets: availability and price">
              <ActionForm action={outletAvailabilityAction} submitLabel="Save outlets">
                <input type="hidden" name="id" value={id} />
                <p className="text-xs text-muted">Leave a price empty to use the standard price{item.price ? ` (${formatSGD(item.price as string)})` : ""}. Outlet prices apply to future sales only.</p>
                {outlets.map((o) => (
                  <div key={o.id as string} className="rounded-xl bg-cream-deep/50 p-3">
                    <Checkbox label={`Offered at ${o.name as string}`} name={`outlet_${o.id}`} defaultChecked={o.available as boolean} />
                    <label className="mt-2 flex items-center gap-2 text-sm">Price here $
                      <input name={`price_${o.id}`} defaultValue={(o.outlet_price as string | null) ?? ""} inputMode="decimal" placeholder="standard" aria-label={`Price at ${o.name as string}`}
                        className="w-24 rounded-lg border border-line bg-white px-2 py-1" />
                    </label>
                  </div>
                ))}
                <Field label="Reason for a price change" name="reason" maxLength={300} placeholder="e.g. Owner confirmed new Ubi price" />
              </ActionForm>
              <Link href="/admin/menu/import" className="mt-3 inline-block text-xs font-semibold text-leaf-deep underline">Update prices from a Google menu screenshot</Link>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
