import "server-only";
import { db } from "../db";
import { audit } from "../audit";
import { logError } from "../log";
import { getObject } from "../storage";
import { getSetting } from "../settings";
import { extractDocument, ExtractionUnavailable } from "./extract";
import { validateExtraction } from "./validate";

export type RunResult = { ok: true; status: "needs_review" | "refused" } | { ok: false; error: string };

/**
 * Runs one AI extraction attempt for a stored document and records it.
 * The result is only ever a DRAFT for human review: this function never
 * creates sales or expenses.
 */
export async function runExtraction(documentId: string, actor: { id: string; email: string }): Promise<RunResult> {
  const sql = db();
  if ((await getSetting<boolean>("ai.extraction_enabled")) === false) return { ok: false, error: "AI extraction is turned off in Settings." };
  // Claim the document atomically so two clicks can't run in parallel.
  const [doc] = await sql`
    update app.documents set status = 'processing', error_message = null
     where id = ${documentId} and deleted_at is null and status in ('uploaded','needs_review','failed')
     returning id, storage_path, mime_type, doc_type_hint`;
  if (!doc) return { ok: false, error: "This document can't be processed right now (already processing, approved or rejected)." };
  const [{ n }] = await sql`select coalesce(max(attempt_no), 0) + 1 as n from app.document_extractions where document_id = ${documentId}`;
  const attempt = Number(n);
  try {
    const buf = await getObject(doc.storage_path as string);
    if (!buf) throw new Error("Stored file is missing");
    const out = await extractDocument(buf, doc.mime_type as "application/pdf" | "image/jpeg" | "image/png", doc.doc_type_hint as string | null);
    const warnings = out.result ? validateExtraction(out.result) : [];
    // Take a fresh client after the (possibly long) AI call: db() may have
    // replaced an idle client in the meantime (see db.ts).
    const w = db();
    await w`
      insert into app.document_extractions (document_id, attempt_no, model, status, result, warnings, overall_confidence, input_tokens, output_tokens, duration_ms, error_message, created_by)
      values (${documentId}, ${attempt}, ${out.model}, ${out.status}, ${out.result ? w.json(out.result as never) : null}, ${w.json(warnings as never)},
              ${out.result ? Math.max(0, Math.min(1, out.result.overall_confidence)) : null}, ${out.inputTokens}, ${out.outputTokens}, ${out.durationMs}, ${out.message ?? null}, ${actor.id})`;
    await w`update app.documents set status = ${out.status === "succeeded" ? "needs_review" : "failed"}, error_message = ${out.message ?? null} where id = ${documentId}`;
    await audit({ actorUserId: actor.id, actorLabel: actor.email, action: "documents.extract", resourceType: "document", resourceId: documentId,
      metadata: { attempt, status: out.status, model: out.model, warnings: warnings.length } });
    return { ok: true, status: out.status === "succeeded" ? "needs_review" : "refused" };
  } catch (err) {
    const message = err instanceof ExtractionUnavailable ? err.message : "The AI service couldn't read this document. You can retry, or enter the details manually.";
    if (!(err instanceof ExtractionUnavailable)) logError("documents.extract_failed", err, { documentId });
    await db()`
      insert into app.document_extractions (document_id, attempt_no, model, status, error_message, created_by)
      values (${documentId}, ${attempt}, ${process.env.ANTHROPIC_MODEL ?? "unknown"}, 'failed', ${message}, ${actor.id})`;
    await db()`update app.documents set status = 'failed', error_message = ${message} where id = ${documentId}`;
    await audit({ actorUserId: actor.id, actorLabel: actor.email, action: "documents.extract", outcome: "failure", resourceType: "document", resourceId: documentId, metadata: { attempt } });
    return { ok: false, error: message };
  }
}
