"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { fail, ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { fromSgLocalInput } from "@/lib/format";
import { toCents } from "@/lib/money";
import { generatePromoCode } from "@/lib/promotions-calc";
import { checkOrRedeem } from "@/lib/promotions";
import { invalidate } from "@/lib/revalidate";
import { bool, optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { promotionFilters } from "@/lib/lists/promotions";

const amt = z.string().nullable().transform((v, ctx) => {
  if (!v) return null;
  try { const c = toCents(v); if (c <= 0) throw new Error(); return (c / 100).toFixed(2); } catch { ctx.addIssue({ code: "custom", message: "must be a positive amount" }); return z.NEVER; }
});

const PromoSchema = z.object({
  name: z.string().trim().min(3).max(120),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,24}$/, "code must be 4–24 letters/numbers"),
  promotionType: z.enum(["percentage", "fixed_amount", "free_item", "min_spend", "outlet_specific", "item_specific", "limited_time"]),
  discountType: z.enum(["percentage", "fixed_amount", "free_item"]),
  discountValue: amt, minSpend: amt, maxDiscount: amt,
  freeItemId: z.uuid().nullable(),
  startsAt: z.date("enter a start date"), endsAt: z.date("enter an end date"),
  allOutlets: z.boolean(), allItems: z.boolean(),
  outletIds: z.array(z.uuid()), itemIds: z.array(z.uuid()), categoryIds: z.array(z.uuid()),
  totalLimit: z.coerce.number().int().positive().nullable(), perCustomerLimit: z.coerce.number().int().positive().nullable(),
  firstTimeOnly: z.boolean(), stackable: z.boolean(), isPublic: z.boolean(),
  publicDescription: z.string().trim().max(500).nullable(), internalDescription: z.string().trim().max(1000).nullable(),
  terms: z.string().trim().max(3000).nullable(),
}).refine((v) => v.endsAt > v.startsAt, { message: "End must be after start", path: ["endsAt"] })
  .refine((v) => v.discountType !== "percentage" || (v.discountValue !== null && Number(v.discountValue) <= 100), { message: "Percentage must be between 0 and 100", path: ["discountValue"] })
  .refine((v) => v.discountType !== "fixed_amount" || v.discountValue !== null, { message: "Enter the discount amount", path: ["discountValue"] })
  .refine((v) => v.discountType !== "free_item" || v.freeItemId !== null, { message: "Choose the free item", path: ["freeItemId"] })
  .refine((v) => v.allOutlets || v.outletIds.length > 0, { message: "Choose at least one outlet, or make it valid at all outlets", path: ["outletIds"] })
  .refine((v) => v.allItems || v.itemIds.length + v.categoryIds.length > 0, { message: "Choose eligible items/categories, or make it valid on all items", path: ["itemIds"] });

function parse(fd: FormData) {
  const n = (k: string) => (str(fd, k) === "" ? null : str(fd, k));
  return PromoSchema.parse({
    name: str(fd, "name"), code: str(fd, "code"), promotionType: str(fd, "promotion_type"), discountType: str(fd, "discount_type"),
    discountValue: n("discount_value"), minSpend: n("min_spend"), maxDiscount: n("max_discount"), freeItemId: optStr(fd, "free_item_id"),
    startsAt: fromSgLocalInput(str(fd, "starts_at")), endsAt: fromSgLocalInput(str(fd, "ends_at")),
    allOutlets: bool(fd, "all_outlets"), allItems: bool(fd, "all_items"),
    outletIds: fd.getAll("outlet_ids").map(String), itemIds: fd.getAll("item_ids").map(String), categoryIds: fd.getAll("category_ids").map(String),
    totalLimit: n("total_limit"), perCustomerLimit: n("per_customer_limit"), firstTimeOnly: bool(fd, "first_time_only"),
    stackable: bool(fd, "stackable"), isPublic: bool(fd, "is_public"),
    publicDescription: optStr(fd, "public_description"), internalDescription: optStr(fd, "internal_description"), terms: optStr(fd, "terms"),
  });
}

export const savePromotionAction = safeAction("promotions.save", async (fd) => {
  const s = await requireAction("promotions.manage");
  const id = optStr(fd, "id");
  if (id) z.uuid().parse(id);
  const v = parse(fd);
  const newId = await db().begin(async (tx) => {
    const [clash] = await tx`select id from app.promotions where code = ${v.code} and status <> 'archived' and id is distinct from ${id}::uuid`;
    if (clash) throw new UserError(`The code ${v.code} is already used by another promotion.`);
    let pid = id;
    if (id) {
      const [cur] = await tx`select status from app.promotions where id = ${id} for update`;
      if (!cur) throw new UserError("Promotion not found.");
      await tx`update app.promotions set name = ${v.name}, code = ${v.code}, promotion_type = ${v.promotionType}, discount_type = ${v.discountType},
                 discount_value = ${v.discountValue}, min_spend = ${v.minSpend}, max_discount = ${v.maxDiscount}, free_item_id = ${v.freeItemId},
                 starts_at = ${v.startsAt}, ends_at = ${v.endsAt}, all_outlets = ${v.allOutlets}, all_items = ${v.allItems},
                 total_redemption_limit = ${v.totalLimit}, per_customer_limit = ${v.perCustomerLimit}, first_time_only = ${v.firstTimeOnly},
                 stackable = ${v.stackable}, is_public = ${v.isPublic}, public_description = ${v.publicDescription},
                 internal_description = ${v.internalDescription}, terms = ${v.terms}, updated_by = ${s.user.id} where id = ${id}`;
      await tx`delete from app.promotion_outlets where promotion_id = ${id}`;
      await tx`delete from app.promotion_items where promotion_id = ${id}`;
      await tx`delete from app.promotion_categories where promotion_id = ${id}`;
    } else {
      const [row] = await tx`
        insert into app.promotions (name, code, promotion_type, discount_type, discount_value, min_spend, max_discount, free_item_id, starts_at, ends_at,
                                    all_outlets, all_items, total_redemption_limit, per_customer_limit, first_time_only, stackable, is_public,
                                    public_description, internal_description, terms, status, created_by, updated_by)
        values (${v.name}, ${v.code}, ${v.promotionType}, ${v.discountType}, ${v.discountValue}, ${v.minSpend}, ${v.maxDiscount}, ${v.freeItemId}, ${v.startsAt}, ${v.endsAt},
                ${v.allOutlets}, ${v.allItems}, ${v.totalLimit}, ${v.perCustomerLimit}, ${v.firstTimeOnly}, ${v.stackable}, ${v.isPublic},
                ${v.publicDescription}, ${v.internalDescription}, ${v.terms}, 'draft', ${s.user.id}, ${s.user.id})
        returning id`;
      pid = row.id as string;
    }
    if (!v.allOutlets) for (const o of v.outletIds) await tx`insert into app.promotion_outlets (promotion_id, outlet_id) values (${pid}, ${o})`;
    if (!v.allItems) {
      for (const i of v.itemIds) await tx`insert into app.promotion_items (promotion_id, menu_item_id) values (${pid}, ${i})`;
      for (const c of v.categoryIds) await tx`insert into app.promotion_categories (promotion_id, category_id) values (${pid}, ${c})`;
    }
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: id ? "promotions.update" : "promotions.create", resourceType: "promotion", resourceId: pid, metadata: { name: v.name, code: v.code } });
    return pid!;
  });
  invalidate("promotions");
  if (!id && fd.get("_from") === "list") return ok(`Promotion "${v.name}" created as a draft.`, { href: `/admin/promotions/${newId}`, hrefLabel: "Open to activate" });
  if (!id) redirect(`/admin/promotions/${newId}?saved=1`);
  return ok("Promotion saved.");
});

const TRANSITIONS: Record<string, { from: string[]; to: string }> = {
  activate: { from: ["draft", "paused"], to: "active" },
  pause: { from: ["active"], to: "paused" },
  end: { from: ["active", "paused", "draft"], to: "ended" },
  archive: { from: ["ended", "draft"], to: "archived" },
};

export const promotionStatusAction = safeAction("promotions.status", async (fd) => {
  const s = await requireAction("promotions.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const op = z.enum(["activate", "pause", "end", "archive"]).parse(str(fd, "op"));
  const t = TRANSITIONS[op];
  const [row] = await db()`update app.promotions set status = ${t.to}, updated_by = ${s.user.id} where id = ${id} and status = any(${t.from}::text[]) and (${op} <> 'activate' or ends_at > now()) returning name`;
  if (!row) throw new UserError(op === "activate" ? "Can't activate: check the status and that the end date hasn't passed." : "That change isn't possible from the promotion's current status.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: `promotions.${op}`, resourceType: "promotion", resourceId: id });
  invalidate("promotions");
  return ok(`Promotion ${t.to}.`);
});

export const duplicatePromotionAction = safeAction("promotions.duplicate", async (fd) => {
  const s = await requireAction("promotions.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const newId = await db().begin(async (tx) => {
    const [p] = await tx`select * from app.promotions where id = ${id}`;
    if (!p) throw new UserError("Promotion not found.");
    let code = generatePromoCode(8);
    for (let i = 0; i < 5; i++) {
      const [c] = await tx`select 1 from app.promotions where code = ${code}`;
      if (!c) break;
      code = generatePromoCode(8);
    }
    const [row] = await tx`
      insert into app.promotions (name, code, promotion_type, discount_type, discount_value, min_spend, max_discount, free_item_id, starts_at, ends_at,
                                  all_outlets, all_items, total_redemption_limit, per_customer_limit, first_time_only, stackable, is_public,
                                  public_description, internal_description, terms, status, created_by, updated_by)
      select ${"Copy of " + p.name}, ${code}, promotion_type, discount_type, discount_value, min_spend, max_discount, free_item_id, starts_at, ends_at,
             all_outlets, all_items, total_redemption_limit, per_customer_limit, first_time_only, stackable, is_public,
             public_description, internal_description, terms, 'draft', ${s.user.id}, ${s.user.id}
        from app.promotions where id = ${id} returning id`;
    await tx`insert into app.promotion_outlets select ${row.id}, outlet_id from app.promotion_outlets where promotion_id = ${id}`;
    await tx`insert into app.promotion_items select ${row.id}, menu_item_id from app.promotion_items where promotion_id = ${id}`;
    await tx`insert into app.promotion_categories select ${row.id}, category_id from app.promotion_categories where promotion_id = ${id}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "promotions.duplicate", resourceType: "promotion", resourceId: row.id as string, metadata: { from: id } });
    return row.id as string;
  });
  redirect(`/admin/promotions/${newId}?saved=1`);
});

export const redeemAction = safeAction("promotions.redeem", async (fd) => {
  const s = await requireAction("promotions.redeem");
  const confirm = str(fd, "mode") === "confirm";
  let order: number, eligible: number | null = null;
  try {
    order = toCents(str(fd, "order_amount"));
    if (str(fd, "eligible_amount")) eligible = toCents(str(fd, "eligible_amount"));
  } catch { throw new UserError("Enter the bill amount, e.g. 18.50"); }
  const outletId = z.uuid("choose the outlet").parse(str(fd, "outlet_id"));
  const r = await db().begin((tx) => checkOrRedeem(tx, { code: str(fd, "code"), outletId, orderAmount: order, eligibleAmount: eligible, phone: optStr(fd, "phone"), transactionId: null }, confirm, s.user.id));
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: confirm ? "promotions.redeem" : "promotions.check", outcome: r.evaluation.eligible ? "success" : "failure",
    resourceType: "promotion", resourceId: r.promotion.id, metadata: { ref: r.ref, discount: r.evaluation.discount, reasons: r.evaluation.reasons } });
  if (!r.evaluation.eligible) return fail(`${r.promotion.code} can't be used:`, r.evaluation.reasons);
  const d = `$${(r.evaluation.discount / 100).toFixed(2)}`;
  if (confirm) { invalidate("promotions"); return ok(`Redeemed ✔ ${r.promotion.name}: discount ${d}. Reference ${r.ref}.`); }
  return ok(`Valid: ${r.promotion.name}. Discount ${d}${r.promotion.allItems ? "" : " (on eligible items)"}. Press “Confirm redemption” to record it.`);
});

export const reverseRedemptionAction = safeAction("promotions.reverse", async (fd) => {
  const s = await requireAction("promotions.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const reason = z.string().trim().min(5).max(300).parse(str(fd, "reason"));
  const [row] = await db()`update app.promotion_redemptions set status = 'reversed', reversed_by = ${s.user.id}, reversed_at = now(), reverse_reason = ${reason}
                           where id = ${id} and status = 'confirmed' returning redemption_ref, promotion_id`;
  if (!row) throw new UserError("Already reversed.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "promotions.reverse_redemption", resourceType: "promotion", resourceId: row.promotion_id as string, metadata: { ref: row.redemption_ref, reason } });
  invalidate("promotions");
  return ok(`Redemption ${row.redemption_ref} reversed.`);
});

/**
 * Row/bulk actions. "Delete" archives the promotion (ending it if it is still running);
 * redemptions and their discount history are never removed.
 */
const BULK_TRANSITIONS: Record<string, { from: string[]; to: string; done: string }> = {
  pause: { from: ["active"], to: "paused", done: "paused" },
  end: { from: ["active", "paused", "draft"], to: "ended", done: "ended" },
  archive: { from: ["draft", "active", "paused", "ended"], to: "archived", done: "archived" },
};
export const promotionBulkAction = safeBulk("promotions", async (input) => {
  const s = await requireAction("promotions.manage");
  const op = z.enum(["pause", "end", "archive"]).parse(input.op);
  const t = BULK_TRANSITIONS[op];
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select p.id from app.promotions p where ${promotionFilters(sql, sp).where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = await tx`update app.promotions set status = ${t.to}, updated_by = ${s.user.id}
                        where id = any(${ids}::uuid[]) and status = any(${t.from}::text[]) returning id, name`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `promotions.bulk_${op}`, resourceType: "promotion", metadata: { ids: r.map((x) => x.id), names: r.map((x) => x.name) } });
    return r;
  });
  invalidate("promotions");
  const skipped = ids.length - rows.length;
  return ok(`${plural(rows.length, "promotion")} ${t.done}.${skipped ? ` ${skipped} skipped (already ${t.to} or not allowed from their status).` : ""}`);
});
