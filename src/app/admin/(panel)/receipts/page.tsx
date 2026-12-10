import Link from "next/link";
import { DocumentUploader } from "@/components/admin/DocumentUploader";
import { PageHeader, Pager, Panel, Table, td } from "@/components/admin/Page";
import { StatusBadge } from "@/components/ui/Badge";
import { input } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import { one, outletOptions, pageFromParams, type SP } from "@/lib/admin-query";
import { aiConfigured } from "@/lib/ai/extract";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "Receipts & AI import" };
const PAGE = 40;
const STATUSES = ["uploaded", "processing", "needs_review", "approved", "rejected", "failed"];

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("documents.view");
  const sp = await searchParams;
  const status = STATUSES.includes(one(sp, "status") ?? "") ? one(sp, "status")! : null;
  const page = pageFromParams(sp);
  const sql = db();
  const where = sql`d.deleted_at is null and (${status}::text is null or d.status = ${status}::text)`;
  const [rows, [{ total }], counts, outlets, aiEnabled] = await Promise.all([
    sql`select d.id, d.doc_no, d.original_filename, d.status, d.doc_type_hint, d.created_at, u.full_name as uploader,
               (select overall_confidence from app.document_extractions x where x.document_id = d.id order by attempt_no desc limit 1) as confidence
          from app.documents d left join app.users u on u.id = d.uploaded_by where ${where}
         order by d.created_at desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql`select count(*)::int as total from app.documents d where ${where}`,
    sql`select status, count(*)::int as n from app.documents where deleted_at is null group by status`,
    outletOptions(), getSetting<boolean>("ai.extraction_enabled"),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.status as string, c.n as number]));
  const aiReady = aiConfigured() && aiEnabled !== false;
  return (
    <>
      <PageHeader title="Receipts & AI import"
        description="Upload a receipt or sales report and Claude reads it into a draft. You check every field, fix anything wrong, and approve — only then is a sale or expense created. Nothing is ever approved automatically." />
      {s.permissions.has("documents.upload") && (
        <Panel className="mb-6">
          {!aiReady && <p className="mb-3 rounded-xl bg-yolk/20 px-4 py-2 text-sm">AI reading is {aiConfigured() ? "turned off in Settings" : "not configured (ANTHROPIC_API_KEY)"}. You can still upload and enter details manually.</p>}
          <DocumentUploader outlets={outlets} aiReady={aiReady} />
        </Panel>
      )}
      <Panel>
        <form className="mb-3 flex flex-wrap items-end gap-3" method="get">
          <label className="text-xs font-semibold text-muted">Status
            <select name="status" defaultValue={status ?? ""} className={input + " mt-1 py-2"}>
              <option value="">All</option>{STATUSES.map((x) => <option key={x} value={x}>{x.replace("_", " ")} ({count[x] ?? 0})</option>)}
            </select></label>
          <button className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Filter</button>
          {(count.needs_review ?? 0) > 0 && <Link className="text-sm font-semibold text-leaf-deep underline" href="?status=needs_review">{count.needs_review} waiting for review</Link>}
        </form>
        <Table head={["Document", "File", "Type", "Status", "AI confidence", "Uploaded"]}
          empty={rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">No documents yet.</p> : null}>
          {rows.map((r) => (
            <tr key={r.id as string} className="hover:bg-cream/60">
              <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/receipts/${r.id}`}>{r.doc_no as string}</Link></td>
              <td className={td + " max-w-48 truncate"}>{r.original_filename as string}</td>
              <td className={td}>{((r.doc_type_hint as string) ?? "—").replace("_", " ")}</td>
              <td className={td}><StatusBadge status={r.status as string} /></td>
              <td className={td}>{r.confidence === null ? "—" : `${Math.round(Number(r.confidence) * 100)}%`}</td>
              <td className={td}>{fmtDateTime(r.created_at as Date)}<span className="block text-xs text-muted">{(r.uploader as string) ?? ""}</span></td>
            </tr>
          ))}
        </Table>
        <Pager page={page} pageSize={PAGE} total={total as number} params={{ status: status ?? undefined }} />
      </Panel>
    </>
  );
}
