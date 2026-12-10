"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { safeAction, str, UserError } from "@/lib/safe-action";

export const enquiryStatusAction = safeAction("enquiries.status", async (fd) => {
  const s = await requireAction("enquiries.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const status = z.enum(["new", "in_progress", "closed", "spam"]).parse(str(fd, "status"));
  const [row] = await db()`update app.customer_enquiries set status = ${status}, handled_by = ${s.user.id}, handled_at = now() where id = ${id} returning id`;
  if (!row) throw new UserError("Enquiry not found.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "enquiries.status", resourceType: "enquiry", resourceId: id, metadata: { status } });
  return ok(`Marked as ${status.replace("_", " ")}.`);
});
