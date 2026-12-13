import Link from "next/link";
import { DocumentUploader } from "@/components/admin/DocumentUploader";
import { PageHeader, Panel } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { StatusBadge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions, type SP } from "@/lib/admin-query";
import { aiConfigured } from "@/lib/ai/extract";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { DOCUMENT_STATUSES as STATUSES, documentFilters } from "@/lib/lists/documents";
import { getSetting } from "@/lib/settings";
import { documentBulkAction } from "./actions";

export const metadata = { title: "Receipts & AI import" };

const BULK: BulkOp[] = [
  { op: "reject", label: "Reject", confirm: { title: "Reject these documents?", description: "No sales or expenses are created from them. Approved documents are skipped.", confirmLabel: "Reject", reason: { label: "Reason (kept on each document)", placeholder: "e.g. duplicate upload, not a receipt" } } },
  { op: "delete", label: "Remove", tone: "danger", confirm: { title: "Remove these documents from the list?", description: "They are hidden here but kept on record (soft delete) for the audit trail. Approved documents, which back up sales or expenses, are never removed.", confirmLabel: "Remove" } },
];

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("documents.view");
  const sp = await searchParams;
  const sql = db();
  const f = documentFilters(sql, sp);
  const [[{ total }], counts, outlets, aiEnabled] = await Promise.all([
    sql`select count(*)::int as total from app.documents d where ${f.where}`,
    sql`select status, count(*)::int as n from app.documents where deleted_at is null group by status`,
    outletOptions(), getSetting<boolean>("ai.extraction_enabled"),
  ]);
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/receipts");
  const rows = await sql`select d.id, d.doc_no, d.original_filename, d.status, d.doc_type_hint, d.created_at, u.full_name as uploader,
               (select overall_confidence from app.document_extractions x where x.document_id = d.id order by attempt_no desc limit 1) as confidence
          from app.documents d left join app.users u on u.id = d.uploaded_by where ${f.where}
         order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  const canReview = s.permissions.has("documents.approve");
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
      {(count.needs_review ?? 0) > 0 && f.status !== "needs_review" && (
        <p className="mb-3 rounded-xl bg-yolk/20 px-4 py-2 text-sm"><Link className="font-semibold text-leaf-deep underline" href="?status=needs_review">{count.needs_review} document(s) waiting for review</Link></p>
      )}
      <AdminList toolbar={<>
        <SearchBox placeholder="Document no. or file name" />
        <FilterSelect name="status" label="Status" options={STATUSES.map((x) => ({ value: x, label: `${x.replace("_", " ")} (${count[x] ?? 0})` }))} />
        <ClearFilters keys={["q", "status", "sort", "dir"]} />
      </>}>
        <DataTable noun="document" info={info} action={canReview ? documentBulkAction : undefined} bulk={canReview ? BULK : []} rowDelete={BULK[1]} deleteDenied="Your role can't remove documents. Ask an administrator."
          editLabel="Review" empty={f.q ? `No documents match “${f.q}”.` : "No documents yet."}
          columns={[{ label: "Document" }, { label: "File" }, { label: "Type" }, { label: "Status", sort: "status" }, { label: "AI confidence" }, { label: "Uploaded", sort: "uploaded" }]}
          rows={rows.map((r) => ({
            id: r.id as string, label: `${r.doc_no} (${r.original_filename})`, editHref: `/admin/receipts/${r.id}`,
            actionable: r.status !== "approved" && r.status !== "processing",
            deleteDisabled: r.status === "approved" ? "Approved documents are kept as financial records." : r.status === "processing" ? "Still being read. Try again in a moment." : undefined,
            cells: cells(
              <Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/receipts/${r.id}`}>{r.doc_no as string}</Link>,
              <span className="block max-w-48 truncate">{r.original_filename as string}</span>,
              ((r.doc_type_hint as string) ?? "—").replace("_", " "),
              <StatusBadge status={r.status as string} />,
              r.confidence === null ? "—" : `${Math.round(Number(r.confidence) * 100)}%`,
              <>{fmtDateTime(r.created_at as Date)}<span className="block text-xs text-muted">{(r.uploader as string) ?? ""}</span></>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
