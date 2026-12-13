import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { PromotionForm } from "@/components/admin/PromotionForm";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime, toSgLocalInput } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { promotionFilters } from "@/lib/lists/promotions";
import { formatSGD } from "@/lib/money";
import { promoFormOptions } from "@/lib/promo-admin";
import { generatePromoCode } from "@/lib/promotions-calc";
import { promotionBulkAction, savePromotionAction } from "./actions";

export const metadata = { title: "Promotions" };

const BULK: BulkOp[] = [
  { op: "pause", label: "Pause", confirm: { title: "Pause these promotions?", description: "Codes stop working until a promotion is activated again. Only active promotions are paused.", confirmLabel: "Pause" } },
  { op: "end", label: "End now", confirm: { title: "End these promotions now?", description: "Codes stop working permanently. Redemption history is kept.", confirmLabel: "End now" } },
  { op: "archive", label: "Archive", tone: "danger", confirm: { title: "Archive these promotions?", description: "Running promotions end immediately and are hidden from this list. Redemptions and discount history are kept.", confirmLabel: "Archive" } },
];

export default async function PromotionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("promotions.view");
  const sp = await searchParams;
  const canManage = s.permissions.has("promotions.manage");
  const sql = db();
  const f = promotionFilters(sql, sp);
  const [{ total }] = await sql`select count(*)::int as total from app.promotions p where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/promotions");
  const [rows, opts] = await Promise.all([
    sql`
      select p.id, p.name, p.code, p.status, p.discount_type, p.discount_value::text as dv, p.starts_at, p.ends_at, p.is_public, p.total_redemption_limit,
             (select count(*) from app.promotion_redemptions r where r.promotion_id = p.id and r.status = 'confirmed')::int as redeemed,
             (select coalesce(sum(r.discount_amount), 0) from app.promotion_redemptions r where r.promotion_id = p.id and r.status = 'confirmed')::text as discount_given,
             (select count(*) from app.analytics_events e where e.promotion_id = p.id and e.event_type = 'promotion_code_copy')::int as copies
        from app.promotions p where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`,
    canManage ? promoFormOptions() : null,
  ]);
  const now = new Date();
  return (
    <>
      <PageHeader title="Promotions & vouchers" description="Codes are redeemed in person at the stall. Code copies on the website are interest signals, not sales."
        actions={s.permissions.has("promotions.redeem") ? <Link className={button("yolk", "sm")} href="/admin/promotions/redeem">Redeem a code</Link> : null} />
      <AdminList
        create={canManage && opts ? { label: "New promotion", title: "New promotion (starts as a draft)", form: (
          <PromotionForm action={savePromotionAction} {...opts}
            d={{ code: generatePromoCode(8), starts_at: toSgLocalInput(now), ends_at: toSgLocalInput(new Date(now.getTime() + 30 * 86400_000)) }} />
        ) } : undefined}
        toolbar={<>
          <SearchBox placeholder="Name or code" />
          <FilterSelect name="status" label="Status" allLabel="Current (not archived)" options={[
            { value: "active", label: "Active" }, { value: "draft", label: "Draft" }, { value: "paused", label: "Paused" }, { value: "ended", label: "Ended" },
            { value: "archived", label: "Archived" }, { value: "all", label: "Everything" }]} />
          <ClearFilters keys={["q", "status", "sort", "dir"]} />
        </>}
      >
        <DataTable noun="promotion" info={info} action={canManage ? promotionBulkAction : undefined} bulk={canManage ? BULK : []} rowDelete={BULK[2]} deleteDenied="Your role can't archive promotions. Ask an administrator."
          empty={f.q ? `No promotions match “${f.q}”.` : "No promotions yet."}
          columns={[{ label: "Promotion", sort: "name" }, { label: "Code" }, { label: "Offer" }, { label: "Runs", sort: "ends" }, { label: "Status", sort: "status" }, { label: "Redeemed" }, { label: "Discount given" }, { label: "Code copies" }]}
          rows={rows.map((p) => ({
            id: p.id as string, label: `${p.name} (${p.code})`, editHref: `/admin/promotions/${p.id}`, deletable: p.status !== "archived", deleteDisabled: p.status === "archived" ? "Already archived." : undefined, muted: p.status === "archived",
            cells: cells(
              <><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/promotions/${p.id}`}>{p.name as string}</Link>{!p.is_public && <Badge className="ml-1">private</Badge>}</>,
              <span className="font-mono">{p.code as string}</span>,
              p.discount_type === "percentage" ? `${Number(p.dv)}% off` : p.discount_type === "fixed_amount" ? `${formatSGD(p.dv as string)} off` : "Free item",
              <span className="text-xs">{fmtDateTime(p.starts_at as Date)}<br />→ {fmtDateTime(p.ends_at as Date)}</span>,
              <StatusBadge status={p.status as string} />,
              `${p.redeemed}${p.total_redemption_limit ? ` / ${p.total_redemption_limit}` : ""}`,
              formatSGD(p.discount_given as string),
              String(p.copies),
            ),
          }))} />
      </AdminList>
    </>
  );
}
