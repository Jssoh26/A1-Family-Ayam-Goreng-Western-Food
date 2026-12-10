import { notFound } from "next/navigation";
import { PageHeader, Panel, Stat, Table, td } from "@/components/admin/Page";
import { PromotionForm } from "@/components/admin/PromotionForm";
import { ActionForm } from "@/components/ui/ActionForm";
import { StatusBadge } from "@/components/ui/Badge";
import { Field } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime, toSgLocalInput } from "@/lib/format";
import { formatSGD } from "@/lib/money";
import { promoFormOptions } from "@/lib/promo-admin";
import { duplicatePromotionAction, promotionStatusAction, reverseRedemptionAction, savePromotionAction } from "../actions";

export const metadata = { title: "Promotion" };

const OPS: Record<string, { op: string; label: string; variant: "primary" | "outline" | "danger" }[]> = {
  draft: [{ op: "activate", label: "Activate", variant: "primary" }, { op: "end", label: "End", variant: "outline" }, { op: "archive", label: "Archive", variant: "outline" }],
  active: [{ op: "pause", label: "Pause", variant: "outline" }, { op: "end", label: "End now", variant: "danger" }],
  paused: [{ op: "activate", label: "Resume", variant: "primary" }, { op: "end", label: "End", variant: "danger" }],
  ended: [{ op: "archive", label: "Archive", variant: "outline" }],
};

export default async function PromotionDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const s = await requirePage("promotions.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [p] = await sql`select *, discount_value::text as dv, min_spend::text as ms, max_discount::text as md from app.promotions where id = ${id}`;
  if (!p) notFound();
  const manage = s.permissions.has("promotions.manage");
  const [links, reds, [stats], events, opts] = await Promise.all([
    sql`select (select coalesce(array_agg(outlet_id), '{}') from app.promotion_outlets where promotion_id = ${id}) as o,
               (select coalesce(array_agg(menu_item_id), '{}') from app.promotion_items where promotion_id = ${id}) as i,
               (select coalesce(array_agg(category_id), '{}') from app.promotion_categories where promotion_id = ${id}) as c`,
    sql`select r.*, o.name as outlet, u.full_name from app.promotion_redemptions r join app.outlets o on o.id = r.outlet_id left join app.users u on u.id = r.redeemed_by
         where r.promotion_id = ${id} order by r.redeemed_at desc limit 100`,
    sql`select count(*) filter (where status = 'confirmed')::int as n, coalesce(sum(discount_amount) filter (where status = 'confirmed'), 0)::text as disc,
               coalesce(sum(order_amount) filter (where status = 'confirmed'), 0)::text as orders, count(distinct customer_ref_hash)::int as customers
          from app.promotion_redemptions where promotion_id = ${id}`,
    sql`select event_type, count(*)::int as n from app.analytics_events where promotion_id = ${id} group by 1`,
    manage ? promoFormOptions() : Promise.resolve(null),
  ]);
  const ev = Object.fromEntries(events.map((e) => [e.event_type as string, e.n as number]));
  const saved = (await searchParams).saved;
  return (
    <>
      <PageHeader title={p.name as string} back={{ href: "/admin/promotions", label: "Promotions" }}
        description={<><StatusBadge status={p.status as string} /> · code <span className="font-mono font-semibold">{p.code as string}</span></>}
        actions={manage ? <div className="flex flex-wrap gap-2">
          {(OPS[p.status as string] ?? []).map((o) => (
            <ActionForm key={o.op} action={promotionStatusAction} hideSubmit className="space-y-0" confirm={`${o.label} this promotion?`}>
              <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={o.op} />
              <button className={`rounded-full px-4 py-2 text-sm font-semibold ${o.variant === "primary" ? "bg-charcoal text-cream" : o.variant === "danger" ? "bg-danger text-white" : "border-2 border-charcoal/70"}`}>{o.label}</button>
            </ActionForm>
          ))}
          <ActionForm action={duplicatePromotionAction} hideSubmit className="space-y-0"><input type="hidden" name="id" value={id} />
            <button className="rounded-full border-2 border-charcoal/70 px-4 py-2 text-sm font-semibold">Duplicate</button></ActionForm>
        </div> : null} />
      {saved && <p role="status" className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">Saved.</p>}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Page views" value={ev.promotion_view ?? 0} sub="Interest, not sales" />
        <Stat label="Code copies" value={ev.promotion_code_copy ?? 0} sub="Interest, not sales" />
        <Stat label="Redemptions" value={stats.n as number} sub={p.total_redemption_limit ? `of ${p.total_redemption_limit}` : "No limit"} />
        <Stat label="Discount given" value={formatSGD(stats.disc as string)} />
        <Stat label="Bills with code" value={formatSGD(stats.orders as string)} sub={`${stats.customers} identified customer(s)`} />
      </div>
      {manage && opts && (
        <Panel title="Edit" className="mb-6">
          <PromotionForm action={savePromotionAction} {...opts} d={{
            id, name: p.name as string, code: p.code as string, promotion_type: p.promotion_type as string, discount_type: p.discount_type as string,
            discount_value: p.dv as string | null, min_spend: p.ms as string | null, max_discount: p.md as string | null, free_item_id: p.free_item_id as string | null,
            starts_at: toSgLocalInput(p.starts_at as Date), ends_at: toSgLocalInput(p.ends_at as Date), all_outlets: p.all_outlets as boolean, all_items: p.all_items as boolean,
            outlet_ids: links[0].o as string[], item_ids: links[0].i as string[], category_ids: links[0].c as string[],
            total_redemption_limit: p.total_redemption_limit as number | null, per_customer_limit: p.per_customer_limit as number | null,
            first_time_only: p.first_time_only as boolean, stackable: p.stackable as boolean, is_public: p.is_public as boolean,
            public_description: p.public_description as string | null, internal_description: p.internal_description as string | null, terms: p.terms as string | null,
          }} />
        </Panel>
      )}
      <Panel title="Redemptions">
        {reds.length === 0 ? <p className="text-sm text-muted">No redemptions yet.</p> : (
          <Table head={["Ref", "When", "Outlet", "Bill", "Discount", "Staff", "Status", ""]}>
            {reds.map((r) => (
              <tr key={r.id as string}>
                <td className={td + " font-mono text-xs"}>{r.redemption_ref as string}</td><td className={td}>{fmtDateTime(r.redeemed_at as Date)}</td>
                <td className={td}>{r.outlet as string}</td><td className={td}>{formatSGD(r.order_amount as string)}</td><td className={td}>{formatSGD(r.discount_amount as string)}</td>
                <td className={td}>{(r.full_name as string) ?? "—"}</td><td className={td}><StatusBadge status={r.status as string} />{r.reverse_reason ? <span className="block text-xs text-muted">{r.reverse_reason as string}</span> : null}</td>
                <td className={td}>{manage && r.status === "confirmed" && (
                  <ActionForm action={reverseRedemptionAction} submitLabel="Reverse" submitVariant="outline" className="flex items-end gap-2 space-y-0" confirm="Reverse this redemption?">
                    <input type="hidden" name="id" value={r.id as string} />
                    <Field label="Reason" name="reason" required minLength={5} maxLength={300} className="w-40" />
                  </ActionForm>
                )}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
