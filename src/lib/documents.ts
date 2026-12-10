import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { sha256Hex } from "./crypto";
import { getSetting } from "./settings";
import { putObject, validateUpload, ALLOWED_UPLOADS, type AllowedMime } from "./storage";

export const DOC_HINTS = ["sales_receipt", "sales_report", "supplier_invoice", "expense_receipt", "other"] as const;
export type DocHint = (typeof DOC_HINTS)[number];

export async function maxUploadBytes(): Promise<number> {
  const mb = Number(await getSetting<number>("uploads.max_mb")) || 10;
  return Math.min(Math.max(mb, 1), 25) * 1048576;
}

export type StoreResult =
  | { ok: true; id: string; docNo: string }
  | { ok: false; error: string; duplicateId?: string; duplicateNo?: string };

/**
 * Validates (size, magic bytes, unsafe PDF features), de-duplicates by
 * SHA-256, writes to PRIVATE storage and records the document.
 * The original filename is stored as metadata only — never used as a path.
 */
export async function storeDocument(file: File, opts: { userId: string; outletId: string | null; hint: DocHint | null; status?: "uploaded" | "approved" }): Promise<StoreResult> {
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type, await maxUploadBytes());
  if ("error" in v) return { ok: false, error: v.error };
  const sha = sha256Hex(buf);
  const [dup] = await db()`select id, doc_no from app.documents where sha256 = ${sha} and deleted_at is null`;
  if (dup) return { ok: false, error: `This exact file was already uploaded as ${dup.doc_no}.`, duplicateId: dup.id as string, duplicateNo: dup.doc_no as string };
  const now = new Date();
  const storagePath = `private/documents/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ALLOWED_UPLOADS[v.mime as AllowedMime]}`;
  await putObject(storagePath, buf, v.mime);
  const days = Number(await getSetting<number>("documents.retention_days")) || 1826;
  const safeName = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 200) || "upload";
  const [row] = await db()`
    insert into app.documents (original_filename, mime_type, size_bytes, sha256, storage_path, outlet_id, doc_type_hint, status, uploaded_by, retention_until)
    values (${safeName}, ${v.mime}, ${buf.length}, ${sha}, ${storagePath}, ${opts.outletId}, ${opts.hint}, ${opts.status ?? "uploaded"},
            ${opts.userId}, (current_date + ${days}::int))
    returning id, doc_no`;
  return { ok: true, id: row.id as string, docNo: row.doc_no as string };
}
