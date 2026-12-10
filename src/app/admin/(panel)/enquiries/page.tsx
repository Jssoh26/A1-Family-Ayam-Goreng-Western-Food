import Link from "next/link";
import { PageHeader, Pager, Panel, Table, td } from "@/components/admin/Page";
import { StatusBadge } from "@/components/ui/Badge";
import { input } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { one, pageFromParams, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Enquiries" };
const PAGE = 50;

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("enquiries.view");
  const sp = await searchParams;
  const status = ["new", "in_progress", "closed", "spam"].includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const page = pageFromParams(sp);
  const sql = db();
  const [rows, [{ total }]] = await Promise.all([
    sql`select id, name, topic, status, created_at, left(message, 90) as preview from app.customer_enquiries
         where (${status}::text is null or status = ${status}::text) order by created_at desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total from app.customer_enquiries where (${status}::text is null or status = ${status}::text)`,
  ]);
  return (
    <>
      <PageHeader title="Customer enquiries" description="Messages from the website contact form. Personal data here is protected under the PDPA — use it only to reply. Closed and spam enquiries are deleted automatically after 2 years." />
      <Panel>
        <form method="get" className="mb-3 flex items-end gap-3">
          <label className="text-xs font-semibold text-muted">Status
            <select name="status" defaultValue={status ?? ""} className={input + " mt-1 py-2"}>
              <option value="">All</option><option value="new">New</option><option value="in_progress">In progress</option><option value="closed">Closed</option><option value="spam">Spam</option>
            </select></label>
          <button className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Filter</button>
        </form>
        <Table head={["From", "Topic", "Message", "Received", "Status"]} empty={rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">No enquiries.</p> : null}>
          {rows.map((r) => (
            <tr key={r.id as string} className="hover:bg-cream/60">
              <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/enquiries/${r.id}`}>{r.name as string}</Link></td>
              <td className={td}>{r.topic as string}</td><td className={td + " text-muted"}>{r.preview as string}</td>
              <td className={td}>{fmtDateTime(r.created_at as Date)}</td><td className={td}><StatusBadge status={r.status as string} /></td>
            </tr>
          ))}
        </Table>
        <Pager page={page} pageSize={PAGE} total={total as number} params={{ status: status ?? undefined }} />
      </Panel>
    </>
  );
}
