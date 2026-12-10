import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { StatusBadge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Outlets" };

export default async function OutletsPage() {
  await requirePage("outlets.manage");
  const rows = await db()`select o.*, u.full_name as verifier from app.outlets o left join app.users u on u.id = o.verified_by order by display_order, name`;
  return (
    <>
      <PageHeader title="Outlets" description="Only outlets marked Active appear on the website. The two historical addresses were imported as “pending verification” — please confirm with the owner whether each is still operating before activating it."
        actions={<Link className={button("primary", "sm")} href="/admin/outlets/new">Add outlet</Link>} />
      <Panel>
        <Table head={["Outlet", "Address", "Status", "Verified"]}>
          {rows.map((o) => (
            <tr key={o.id as string} className="hover:bg-cream/60">
              <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/outlets/${o.id}`}>{o.name as string}</Link>
                {o.coffeeshop_name ? <span className="block text-xs text-muted">{o.coffeeshop_name as string}</span> : null}</td>
              <td className={td}>{[o.address_line, o.unit_no, o.postal_code ? `S(${o.postal_code})` : null].filter(Boolean).join(" ") || "—"}</td>
              <td className={td}><StatusBadge status={o.status as string} /></td>
              <td className={td}>{o.verified_at ? `${fmtDate(o.verified_at as Date)} · ${(o.verifier as string) ?? ""}` : "—"}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
