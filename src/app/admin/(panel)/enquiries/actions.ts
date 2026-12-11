"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { safeAction, str, UserError } from "@/lib/safe-action";
import { resolveIds, safeBulk } from "@/lib/list";
import { enquiryFilters } from "@/lib/lists/enquiries";

export const enquiryStatusAction = safeAction("enquiries.status", async (fd) => {
  const s = await requireAction("enquiries.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const status = z.enum(["new", "in_progress", "closed", "spam"]).parse(str(fd, "status"));
  const [row] = await db()`update app.customer_enquiries set status = ${status}, handled_by = ${s.user.id}, handled_at = now() where id = ${id} returning id`;
  if (!row) throw new UserError("Enquiry not found.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "enquiries.status", resourceType: "enquiry", resourceId: id, metadata: { status } });
  return ok(`Marked as ${status.replace("_", " ")}.`);
});

/**
 * Row/bulk actions. Deleting an enquiry permanently erases the customer's message and contact
 * details (personal data under the PDPA); the audit log keeps only that it happened.
 */
export const enquiryBulkAction = safeBulk("enquiries", async (input) => {
  const s = await requireAction("enquiries.manage");
  const op = z.enum(["in_progress", "closed", "spam", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select e.id from app.customer_enquiries e where ${enquiryFilters(sql, sp).where} limit ${limit}`);
  const n = await sql.begin(async (tx) => {
    const rows = op === "delete"
      ? await tx`delete from app.customer_enquiries where id = any(${ids}::uuid[]) returning id`
      : await tx`update app.customer_enquiries set status = ${op}, handled_by = ${s.user.id}, handled_at = now() where id = any(${ids}::uuid[]) returning id`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `enquiries.bulk_${op}`, resourceType: "enquiry", metadata: { ids: rows.map((r) => r.id) } });
    return rows.length;
  });
  return ok(op === "delete" ? `${n === 1 ? "1 enquiry" : `${n} enquiries`} deleted permanently.` : `${n === 1 ? "1 enquiry" : `${n} enquiries`} marked as ${op.replace("_", " ")}.`);
});
