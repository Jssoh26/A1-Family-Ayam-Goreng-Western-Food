import { BarList, LineChart } from "@/components/admin/Charts";
import { PageHeader, Panel, Stat, Table, td } from "@/components/admin/Page";
import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { ActionForm } from "@/components/ui/ActionForm";
import { StatusBadge } from "@/components/ui/Badge";
import { Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { periodFromParams, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { createExperimentAction, experimentStatusAction } from "./actions";

export const metadata = { title: "Customer analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("analytics.view");
  const { key, from, to, period } = periodFromParams(await searchParams, "last_month");
  const start = period.start ?? new Date("2000-01-01");
  const end = period.end;
  const sql = db();
  const g = period.granularity;
  const [types, trend, viewed, clicked, searches, cats, outlets, devices, experiments, enabled] = await Promise.all([
    sql`select event_type, count(*)::int as n, count(distinct visitor_id)::int as v from app.analytics_events where created_at >= ${start} and created_at < ${end} group by 1`,
    sql`with b as (select generate_series(date_trunc(${g}, ${start}::timestamptz at time zone 'Asia/Singapore'), date_trunc(${g}, (${end}::timestamptz - interval '1 second') at time zone 'Asia/Singapore'), ('1 ' || ${g})::interval) as b)
        select to_char(b.b, 'YYYY-MM-DD') as bucket, count(e.id)::int as n from b left join app.analytics_events e
          on e.event_type = 'page_view' and date_trunc(${g}, e.created_at at time zone 'Asia/Singapore') = b.b and e.created_at >= ${start} and e.created_at < ${end}
         group by b.b order by b.b limit 400`,
    sql`select m.name, count(*)::int as n from app.analytics_events e join app.menu_items m on m.id = e.menu_item_id where e.event_type = 'item_view' and e.created_at >= ${start} and e.created_at < ${end} group by 1 order by 2 desc limit 10`,
    sql`select m.name, count(*)::int as n from app.analytics_events e join app.menu_items m on m.id = e.menu_item_id where e.event_type in ('item_click','featured_click') and e.created_at >= ${start} and e.created_at < ${end} group by 1 order by 2 desc limit 10`,
    sql`select lower(search_term) as t, count(*)::int as n from app.analytics_events where event_type = 'menu_search' and search_term is not null and created_at >= ${start} and created_at < ${end} group by 1 order by 2 desc limit 10`,
    sql`select c.name, count(*)::int as n from app.analytics_events e join app.menu_categories c on c.id = e.category_id where e.event_type = 'category_select' and e.created_at >= ${start} and e.created_at < ${end} group by 1 order by 2 desc limit 10`,
    sql`select coalesce(o.name, 'Unspecified') as name, count(*) filter (where e.event_type = 'directions_click')::int as d, count(*) filter (where e.event_type = 'call_click')::int as c
          from app.analytics_events e left join app.outlets o on o.id = e.outlet_id where e.event_type in ('directions_click','call_click') and e.created_at >= ${start} and e.created_at < ${end} group by 1 order by 2 desc`,
    sql`select coalesce(device, 'unknown') as d, count(*)::int as n from app.analytics_events where event_type = 'page_view' and created_at >= ${start} and created_at < ${end} group by 1 order by 2 desc`,
    sql`select x.*, (select count(*) from app.analytics_events e where e.experiment_id = x.id and e.event_type = 'experiment_impression')::int as imp,
               (select count(*) from app.analytics_events e where e.experiment_id = x.id and e.event_type = 'experiment_click')::int as clk from app.experiments x order by created_at desc`,
    getSetting<boolean>("analytics.enabled"),
  ]);
  const t = Object.fromEntries(types.map((r) => [r.event_type as string, { n: r.n as number, v: r.v as number }]));
  const n = (k: string) => t[k]?.n ?? 0;
  return (
    <>
      <PageHeader title="Customer analytics" description="Anonymous website activity from visitors who accepted analytics cookies. These are views and clicks — they show interest, not purchases, and are never mixed with sales figures." />
      {enabled === false && <p className="mb-4 rounded-xl bg-yolk/20 px-4 py-3 text-sm">Analytics collection is turned off in Settings.</p>}
      <PeriodFilter period={key} from={from} to={to} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Page views" value={n("page_view")} sub={`${t.page_view?.v ?? 0} browser sessions`} />
        <Stat label="Dish detail views" value={n("item_view")} />
        <Stat label="Directions / call taps" value={n("directions_click") + n("call_click")} />
        <Stat label="GrabFood link taps" value={n("order_click")} sub="Taps, not orders" />
        <Stat label="Promo code copies" value={n("promotion_code_copy")} sub="Interest only" />
      </div>
      <Panel className="mt-6"><LineChart title={`Page views by ${g}`} format="count" labels={trend.map((r) => r.bucket as string)} series={[{ name: "Page views", values: trend.map((r) => r.n as number) }]} /></Panel>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel><BarList format="count" title="Most viewed dishes" rows={viewed.map((r) => ({ label: r.name as string, value: r.n as number }))} /></Panel>
        <Panel><BarList format="count" title="Most clicked dishes (menu & featured)" rows={clicked.map((r) => ({ label: r.name as string, value: r.n as number }))} /></Panel>
        <Panel><BarList format="count" title="Top menu searches" rows={searches.map((r) => ({ label: r.t as string, value: r.n as number }))} emptyText="No searches recorded." /></Panel>
        <Panel><BarList format="count" title="Category taps" rows={cats.map((r) => ({ label: r.name as string, value: r.n as number }))} /></Panel>
        <Panel><BarList format="count" title="Directions taps by outlet" rows={outlets.map((r) => ({ label: r.name as string, value: r.d as number, note: `${r.c} call taps` }))} /></Panel>
        <Panel><BarList format="count" title="Devices (page views)" rows={devices.map((r) => ({ label: r.d as string, value: r.n as number }))} /></Panel>
      </div>
      <Panel className="mt-6" title="A/B experiments (foundation)">
        <p className="mb-3 text-sm text-muted">The data model and reporting for experiments are in place. Showing variants to visitors on the public pages is <strong>not wired up yet</strong>, so experiments here won&apos;t change the website until that&apos;s built (see PROJECT_LOG.md).</p>
        {experiments.length > 0 && (
          <Table head={["Experiment", "Surface", "Variants", "Status", "Impressions", "Clicks", "CTR", ""]}>
            {experiments.map((x) => (
              <tr key={x.id as string}>
                <td className={td}>{x.name as string}<span className="block font-mono text-xs text-muted">{x.key as string}</span></td>
                <td className={td}>{x.surface as string}</td>
                <td className={td + " text-xs"}>{(x.variants as { key: string; label: string; weight: number }[]).map((v) => `${v.key.toUpperCase()}: ${v.label} (${v.weight}%)`).join(" · ")}</td>
                <td className={td}><StatusBadge status={x.status as string} /></td>
                <td className={td}>{x.imp as number}</td><td className={td}>{x.clk as number}</td>
                <td className={td}>{(x.imp as number) > 0 ? `${(((x.clk as number) / (x.imp as number)) * 100).toFixed(1)}%` : "—"}</td>
                <td className={td}>{s.permissions.has("settings.manage") && x.status !== "completed" && (
                  <ActionForm action={experimentStatusAction} hideSubmit className="space-y-0"><input type="hidden" name="id" value={x.id as string} /><input type="hidden" name="status" value="completed" />
                    <button className="text-xs font-semibold text-leaf-deep hover:underline">Mark completed</button></ActionForm>)}</td>
              </tr>
            ))}
          </Table>
        )}
        {s.permissions.has("settings.manage") && (
          <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold">+ Plan an experiment</summary>
            <ActionForm action={createExperimentAction} submitLabel="Save draft" resetOnSuccess className="mt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Key" name="key" required maxLength={64} placeholder="hero-cta-2027" />
                <Field label="Name" name="name" required maxLength={120} />
                <Select label="Surface" name="surface" options={[{ value: "hero_cta", label: "Homepage hero button" }, { value: "featured_items", label: "Featured dishes" }, { value: "promo_banner", label: "Promotion banner" }, { value: "menu_layout", label: "Menu layout" }, { value: "featured_category", label: "Featured category" }]} />
                <Field label="Variant A weight %" name="weight_a" type="number" min={1} max={99} defaultValue="50" />
                <Field label="Variant A" name="variant_a" required maxLength={80} placeholder="Explore Our Menu" />
                <Field label="Variant B" name="variant_b" required maxLength={80} placeholder="See today's dishes" />
                <Field label="Description" name="description" maxLength={500} className="sm:col-span-2" />
              </div>
            </ActionForm>
          </details>
        )}
      </Panel>
    </>
  );
}
