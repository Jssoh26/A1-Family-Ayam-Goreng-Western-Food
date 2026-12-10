import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { formatSGD } from "@/lib/money";

export const metadata = { title: "Promotions" };

export default async function PromotionsPage() {
  const s = await requirePage("promotions.view");
  const rows = await db()`
    select p.id, p.name, p.code, p.status, p.discount_type, p.discount_value::text as dv, p.starts_at, p.ends_at, p.is_public, p.total_redemption_limit,
           count(r.id) filter (where r.status = 'confirmed')::int as redeemed, coalesce(sum(r.discount_amount) filter (where r.status = 'confirmed'), 0)::text as discount_given,
           (select count(*) from app.analytics_events e where e.promotion_id = p.id and e.event_type = 'promotion_code_copy')::int as copies
      from app.promotions p left join app.promotion_redemptions r on r.promotion_id = p.id
     where p.status <> 'archived' group by p.id order by (p.status = 'active') desc, p.ends_at desc`;
  return (
    <>
      <PageHeader title="Promotions & vouchers" description="Codes are redeemed in person at the stall. Code copies on the website are interest signals, not sales."
        actions={<>
          {s.permissions.has("promotions.redeem") && <Link className={button("yolk", "sm")} href="/admin/promotions/redeem">Redeem a code</Link>}
          {s.permissions.has("promotions.manage") && <Link className={button("primary", "sm")} href="/admin/promotions/new">New promotion</Link>}
        </>} />
      <Panel>
        <Table head={["Promotion", "Code", "Offer", "Runs", "Status", "Redeemed", "Discount given", "Code copies"]}
          empty={rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">No promotions yet.</p> : null}>
          {rows.map((p) => (
            <tr key={p.id as string} className="hover:bg-cream/60">
              <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/promotions/${p.id}`}>{p.name as string}</Link>{!p.is_public && <Badge className="ml-1">private</Badge>}</td>
              <td className={td + " font-mono"}>{p.code as string}</td>
              <td className={td}>{p.discount_type === "percentage" ? `${Number(p.dv)}% off` : p.discount_type === "fixed_amount" ? `${formatSGD(p.dv as string)} off` : "Free item"}</td>
              <td className={td + " text-xs"}>{fmtDateTime(p.starts_at as Date)}<br />→ {fmtDateTime(p.ends_at as Date)}</td>
              <td className={td}><StatusBadge status={p.status as string} /></td>
              <td className={td}>{p.redeemed as number}{p.total_redemption_limit ? ` / ${p.total_redemption_limit}` : ""}</td>
              <td className={td}>{formatSGD(p.discount_given as string)}</td>
              <td className={td}>{p.copies as number}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
