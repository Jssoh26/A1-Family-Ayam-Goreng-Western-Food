"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { parseSgDate } from "@/lib/periods";
import { invalidate } from "@/lib/revalidate";
import { bool, optStr, safeAction, str } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { reviewFilters } from "@/lib/lists/reviews";

export const saveReviewAction = safeAction("reviews.save", async (fd) => {
  const s = await requireAction("reviews.manage");
  const id = optStr(fd, "id");
  if (id) z.uuid().parse(id);
  if (bool(fd, "delete") && id) {
    await db()`delete from app.reviews where id = ${id}`;
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "reviews.delete", resourceType: "review", resourceId: id });
    invalidate("reviews");
    return ok("Review removed.");
  }
  const v = z.object({
    outletId: z.uuid().nullable(), source: z.enum(["google", "facebook", "instagram", "direct_testimonial"]),
    reviewerName: z.string().trim().max(80).nullable(), showReviewerName: z.boolean(),
    rating: z.coerce.number().int().min(1).max(5).nullable(), content: z.string().trim().min(3).max(4000),
    reviewDate: z.date().nullable(), sourceUrl: z.url({ protocol: /^https$/ }).max(500).nullable(),
    permissionNote: z.string().trim().max(300).nullable(), isVerified: z.boolean(), isPublished: z.boolean(),
  }).refine((x) => !x.isPublished || x.isVerified, { message: "Only verified reviews can be published", path: ["isPublished"] })
    .refine((x) => x.source === "direct_testimonial" || x.sourceUrl, { message: "Add the link to the original review so it can be checked", path: ["sourceUrl"] })
    .refine((x) => !x.isPublished || x.source !== "direct_testimonial" || x.permissionNote, { message: "Record how the customer gave permission before publishing a testimonial", path: ["permissionNote"] })
    .parse({
      outletId: optStr(fd, "outlet_id"), source: str(fd, "source"), reviewerName: optStr(fd, "reviewer_name"), showReviewerName: bool(fd, "show_reviewer_name"),
      rating: optStr(fd, "rating"), content: str(fd, "content"), reviewDate: optStr(fd, "review_date") ? parseSgDate(str(fd, "review_date")) : null,
      sourceUrl: optStr(fd, "source_url"), permissionNote: optStr(fd, "permission_note"), isVerified: bool(fd, "is_verified"), isPublished: bool(fd, "is_published"),
    });
  if (id) {
    await db()`update app.reviews set outlet_id = ${v.outletId}, source = ${v.source}, reviewer_name = ${v.reviewerName}, show_reviewer_name = ${v.showReviewerName},
               rating = ${v.rating}, content = ${v.content}, review_date = ${v.reviewDate}, source_url = ${v.sourceUrl}, permission_note = ${v.permissionNote},
               is_verified = ${v.isVerified}, verified_by = case when ${v.isVerified} then coalesce(verified_by, ${s.user.id}::uuid) else null end, is_published = ${v.isPublished}
               where id = ${id}`;
  } else {
    await db()`insert into app.reviews (outlet_id, source, reviewer_name, show_reviewer_name, rating, content, review_date, source_url, permission_note, is_verified, verified_by, is_published, created_by)
               values (${v.outletId}, ${v.source}, ${v.reviewerName}, ${v.showReviewerName}, ${v.rating}, ${v.content}, ${v.reviewDate}, ${v.sourceUrl}, ${v.permissionNote},
                       ${v.isVerified}, ${v.isVerified ? s.user.id : null}, ${v.isPublished}, ${s.user.id})`;
  }
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: id ? "reviews.update" : "reviews.create", resourceType: "review", resourceId: id, metadata: { source: v.source, published: v.isPublished } });
  invalidate("reviews");
  return ok("Review saved.");
});

/**
 * Row/bulk actions. Publishing only affects reviews already marked verified; delete removes the
 * copied review (reviews are not financial records), and every change is audit-logged.
 */
export const reviewBulkAction = safeBulk("reviews", async (input) => {
  const s = await requireAction("reviews.manage");
  const op = z.enum(["publish", "hide", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select r.id from app.reviews r where ${reviewFilters(sql, sp).where} limit ${limit}`);
  const n = await sql.begin(async (tx) => {
    const rows = op === "delete"
      ? await tx`delete from app.reviews where id = any(${ids}::uuid[]) returning id, source, reviewer_name`
      : await tx`update app.reviews set is_published = ${op === "publish"} where id = any(${ids}::uuid[]) and (${op} = 'hide' or is_verified) returning id`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `reviews.bulk_${op}`, resourceType: "review", metadata: { ids: rows.map((r) => r.id) } });
    return rows.length;
  });
  invalidate("reviews");
  const skipped = ids.length - n;
  const done = op === "delete" ? "deleted" : op === "publish" ? "published" : "hidden from the website";
  return ok(`${plural(n, "review")} ${done}.${skipped && op === "publish" ? ` ${skipped} skipped: only verified reviews can be published.` : ""}`);
});
