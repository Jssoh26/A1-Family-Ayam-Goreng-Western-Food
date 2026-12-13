"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { setOutletItem } from "@/lib/menu-imports";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { fromSgLocalInput } from "@/lib/format";
import { fromCents, toCents } from "@/lib/money";
import { invalidate } from "@/lib/revalidate";
import { bool, optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { menuFilters } from "@/lib/lists/menu";
import { simpleFilters } from "@/lib/lists/simple";
import { deleteObject, putObject, validateUpload } from "@/lib/storage";
import { isBundledImage } from "@/lib/media-src";
import { findLibraryPhoto, libraryPath } from "@/lib/photo-library";

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "item";
const money = (label: string) => z.string().transform((v, ctx) => {
  if (!v) return null;
  try { const c = toCents(v); if (c < 0) throw new Error(); return c; } catch { ctx.addIssue({ code: "custom", message: `${label} must be a valid amount like 6.50` }); return z.NEVER; }
});

const ItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  nameZh: z.string().trim().max(120).nullable(),
  slug: z.string().regex(/^[a-z0-9-]{2,96}$/, "slug may only use a-z, 0-9 and dashes"),
  categoryId: z.uuid("choose a category"),
  description: z.string().trim().max(1000).nullable(),
  price: money("Price"),
  promoPrice: money("Promo price"),
  promoStartsAt: z.date().nullable(),
  promoEndsAt: z.date().nullable(),
  status: z.enum(["draft", "published", "archived"]),
  isAvailable: z.boolean(),
  isFeatured: z.boolean(),
  needsVerification: z.boolean(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
  dietaryNotes: z.string().trim().max(500).nullable(),
  displayOrder: z.coerce.number().int().min(0).max(9999),
  sourceNote: z.string().trim().max(600).nullable(),
}).refine((v) => v.promoPrice === null || (v.price !== null && v.promoPrice < v.price), { message: "Promo price must be lower than the regular price", path: ["promoPrice"] })
  .refine((v) => !v.promoStartsAt || !v.promoEndsAt || v.promoEndsAt > v.promoStartsAt, { message: "Promo end must be after its start", path: ["promoEndsAt"] });

function parseItem(fd: FormData) {
  const name = str(fd, "name");
  return ItemSchema.parse({
    name, nameZh: optStr(fd, "name_zh"), slug: str(fd, "slug") || slugify(name), categoryId: str(fd, "category_id"),
    description: optStr(fd, "description"), price: str(fd, "price"), promoPrice: str(fd, "promo_price"),
    promoStartsAt: fromSgLocalInput(str(fd, "promo_starts_at")), promoEndsAt: fromSgLocalInput(str(fd, "promo_ends_at")),
    status: str(fd, "status"), isAvailable: bool(fd, "is_available"), isFeatured: bool(fd, "is_featured"),
    needsVerification: bool(fd, "needs_verification"),
    tags: str(fd, "tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
    dietaryNotes: optStr(fd, "dietary_notes"), displayOrder: str(fd, "display_order") || "0", sourceNote: optStr(fd, "source_note"),
  });
}
const c2s = (c: number | null) => (c === null ? null : fromCents(c));

export const createMenuItemAction = safeAction("menu.create", async (fd) => {
  const s = await requireAction("menu.manage");
  const v = parseItem(fd);
  const id = await db().begin(async (tx) => {
    const [row] = await tx`
      insert into app.menu_items (slug, category_id, name, name_zh, description, price, promo_price, promo_starts_at, promo_ends_at, status,
                                  is_available, is_featured, tags, dietary_notes, display_order, needs_verification, source_note, created_by, updated_by)
      values (${v.slug}, ${v.categoryId}, ${v.name}, ${v.nameZh}, ${v.description}, ${c2s(v.price)}, ${c2s(v.promoPrice)}, ${v.promoStartsAt}, ${v.promoEndsAt},
              ${v.status}, ${v.isAvailable}, ${v.isFeatured}, ${v.tags}, ${v.dietaryNotes}, ${v.displayOrder}, ${v.needsVerification}, ${v.sourceNote}, ${s.user.id}, ${s.user.id})
      returning id`;
    if (v.price !== null) {
      await tx`insert into app.menu_item_price_history (menu_item_id, price, promo_price, changed_by, reason) values (${row.id}, ${c2s(v.price)}, ${c2s(v.promoPrice)}, ${s.user.id}, 'Initial price')`;
    }
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "menu.create", resourceType: "menu_item", resourceId: row.id as string, metadata: { name: v.name, price: c2s(v.price), status: v.status } });
    return row.id as string;
  });
  invalidate("menu");
  if (fd.get("_from") === "list") return ok(`"${v.name}" created.`, { href: `/admin/menu/${id}`, hrefLabel: "Add photos" });
  redirect(`/admin/menu/${id}?saved=1`);
});

export const updateMenuItemAction = safeAction("menu.update", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const v = parseItem(fd);
  const reason = optStr(fd, "change_reason");
  await db().begin(async (tx) => {
    const [before] = await tx`select * from app.menu_items where id = ${id} for update`;
    if (!before) throw new UserError("Item not found.");
    const priceChanged = c2s(v.price) !== (before.price as string | null) || c2s(v.promoPrice) !== (before.promo_price as string | null);
    if (priceChanged && !reason) throw new UserError("You changed the price — please give a short reason (e.g. 'Owner confirmed new price').");
    await tx`
      update app.menu_items set slug = ${v.slug}, category_id = ${v.categoryId}, name = ${v.name}, name_zh = ${v.nameZh}, description = ${v.description},
             price = ${c2s(v.price)}, promo_price = ${c2s(v.promoPrice)}, promo_starts_at = ${v.promoStartsAt}, promo_ends_at = ${v.promoEndsAt},
             status = ${v.status}, is_available = ${v.isAvailable}, is_featured = ${v.isFeatured}, tags = ${v.tags}, dietary_notes = ${v.dietaryNotes},
             display_order = ${v.displayOrder}, needs_verification = ${v.needsVerification}, source_note = ${v.sourceNote}, updated_by = ${s.user.id}
       where id = ${id}`;
    if (priceChanged) {
      // History only. Past sales keep their own price snapshots and are never touched.
      await tx`update app.menu_item_price_history set effective_to = now() where menu_item_id = ${id} and effective_to is null`;
      await tx`insert into app.menu_item_price_history (menu_item_id, price, promo_price, changed_by, reason) values (${id}, ${c2s(v.price)}, ${c2s(v.promoPrice)}, ${s.user.id}, ${reason})`;
    }
    const changed = Object.fromEntries(([
      ["name", before.name, v.name], ["price", before.price, c2s(v.price)], ["promo_price", before.promo_price, c2s(v.promoPrice)],
      ["status", before.status, v.status], ["is_available", before.is_available, v.isAvailable], ["is_featured", before.is_featured, v.isFeatured],
      ["category_id", before.category_id, v.categoryId], ["description", before.description, v.description],
    ] as [string, unknown, unknown][]).filter(([, a, b]) => a !== b).map(([k, a, b]) => [k, { from: a, to: b }]));
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: priceChanged ? "menu.price_change" : "menu.update", resourceType: "menu_item", resourceId: id, metadata: { changed, reason } });
  });
  invalidate("menu", "promotions");
  return ok("Saved. Changes are live on the website for published items.");
});

export const updateCostAction = safeAction("menu.cost", async (fd) => {
  const s = await requireAction("menu.costs");
  const id = z.uuid().parse(str(fd, "id"));
  let cost: number;
  try { cost = toCents(str(fd, "cost")); } catch { throw new UserError("Enter a valid cost, e.g. 2.40"); }
  if (cost < 0) throw new UserError("Cost can't be negative.");
  const isEstimate = bool(fd, "is_estimate");
  const source = optStr(fd, "source");
  await db().begin(async (tx) => {
    const [before] = await tx`select current_cost from app.menu_items where id = ${id} for update`;
    if (!before) throw new UserError("Item not found.");
    await tx`update app.menu_items set current_cost = ${fromCents(cost)}, cost_is_estimate = ${isEstimate}, updated_by = ${s.user.id} where id = ${id}`;
    await tx`update app.menu_item_cost_history set effective_to = now() where menu_item_id = ${id} and effective_to is null`;
    await tx`insert into app.menu_item_cost_history (menu_item_id, unit_cost, is_estimate, changed_by, source) values (${id}, ${fromCents(cost)}, ${isEstimate}, ${s.user.id}, ${source})`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "menu.cost_change", resourceType: "menu_item", resourceId: id, metadata: { from: before.current_cost, to: fromCents(cost), is_estimate: isEstimate, source } });
  });
  return ok("Cost updated. It applies to sales recorded from now on; earlier sales keep the cost they were recorded with.");
});

/** Max size for a dish photo. Vercel caps a request body at 4.5 MB. */
const MENU_IMAGE_MAX = 4 * 1048576;
const altText = z.string().trim().min(3, "Describe the photo for screen-reader users (alt text, at least 3 characters).").max(200, "Keep the alt text under 200 characters.");

/** Validates an uploaded dish photo and stores it. Nothing is written to the database here. */
async function storeMenuPhoto(file: FormDataEntryValue | null): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a photo to upload.");
  if (file.size > MENU_IMAGE_MAX) throw new UserError("That photo is larger than 4 MB. Please choose a smaller file.");
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type, MENU_IMAGE_MAX, true);
  // validateUpload's type message also mentions PDFs, which photos don't accept.
  if ("error" in v) throw new UserError(v.error.startsWith("Only PDF") ? "This file isn't a JPG, PNG or WebP image." : v.error);
  if (v.mime === "application/pdf") throw new UserError("This file isn't a JPG, PNG or WebP image.");
  const ext = v.mime === "image/png" ? "png" : v.mime === "image/webp" ? "webp" : "jpg";
  const path = `public/menu/${randomUUID()}.${ext}`;
  await putObject(path, buf, v.mime);
  return path;
}

/** Removes a stored photo that is no longer referenced. Bundled /brand/ files are never touched. */
async function discardPhoto(path: string) {
  if (isBundledImage(path)) return;
  await deleteObject(path).catch((e) => console.error("menu photo cleanup failed", path, e instanceof Error ? e.message : e));
}

export const uploadMenuImageAction = safeAction("menu.image_upload", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const alt = altText.parse(str(fd, "alt_text"));
  const isReal = bool(fd, "is_real_photo");
  const path = await storeMenuPhoto(fd.get("image"));
  try {
    await db().begin(async (tx) => {
      const [item] = await tx`select id from app.menu_items where id = ${id} for update`;
      if (!item) throw new UserError("Item not found.");
      const [{ has, next }] = await tx`select coalesce(bool_or(is_cover), false) as has, coalesce(max(display_order), -1) + 1 as next from app.menu_item_images where menu_item_id = ${id}`;
      await tx`insert into app.menu_item_images (menu_item_id, storage_path, alt_text, is_cover, is_real_photo, display_order, created_by) values (${id}, ${path}, ${alt}, ${!has}, ${isReal}, ${next}, ${s.user.id})`;
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "menu.image_upload", resourceType: "menu_item", resourceId: id, metadata: { path, is_real_photo: isReal } });
    });
  } catch (e) {
    await discardPhoto(path); // don't leave an orphaned file behind
    throw e;
  }
  invalidate("menu");
  return ok(isReal ? "Photo uploaded." : "Photo uploaded. The website labels it as an illustrative photo.");
});

/** Swaps the file of an existing photo, keeping its alt text, label and cover status. The old file is removed only after the new one is saved. */
export const replaceMenuImageAction = safeAction("menu.image_replace", async (fd) => {
  const s = await requireAction("menu.manage");
  const imageId = z.uuid().parse(str(fd, "image_id"));
  const path = await storeMenuPhoto(fd.get("image"));
  let old: string;
  try {
    old = await db().begin(async (tx) => {
      const [img] = await tx`select menu_item_id, storage_path from app.menu_item_images where id = ${imageId} for update`;
      if (!img) throw new UserError("That photo no longer exists. Reload the page.");
      await tx`update app.menu_item_images set storage_path = ${path}, width = null, height = null where id = ${imageId}`;
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "menu.image_replace", resourceType: "menu_item", resourceId: img.menu_item_id as string, metadata: { from: img.storage_path, to: path } });
      return img.storage_path as string;
    });
  } catch (e) {
    await discardPhoto(path);
    throw e;
  }
  await discardPhoto(old);
  invalidate("menu");
  return ok("Photo replaced.");
});

export const updateMenuImageAction = safeAction("menu.image_update", async (fd) => {
  const s = await requireAction("menu.manage");
  const imageId = z.uuid().parse(str(fd, "image_id"));
  const alt = altText.parse(str(fd, "alt_text"));
  const isReal = bool(fd, "is_real_photo");
  await db().begin(async (tx) => {
    const [img] = await tx`select menu_item_id, alt_text, is_real_photo from app.menu_item_images where id = ${imageId} for update`;
    if (!img) throw new UserError("That photo no longer exists. Reload the page.");
    await tx`update app.menu_item_images set alt_text = ${alt}, is_real_photo = ${isReal} where id = ${imageId}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "menu.image_update", resourceType: "menu_item", resourceId: img.menu_item_id as string, metadata: { alt_from: img.alt_text, alt_to: alt, real_from: img.is_real_photo, real_to: isReal } });
  });
  invalidate("menu");
  return ok("Photo details saved.");
});

/** Attaches one of the supplied photos that ship with the site (see src/lib/photo-library.ts) to a dish. */
export const attachLibraryPhotoAction = safeAction("menu.image_attach", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid("Choose a dish.").parse(str(fd, "id"));
  const photo = findLibraryPhoto(str(fd, "file"));
  if (!photo) throw new UserError("That photo isn't in the photo library.");
  const alt = altText.parse(str(fd, "alt_text"));
  const makeCover = bool(fd, "make_cover");
  const path = libraryPath(photo);
  await db().begin(async (tx) => {
    const [item] = await tx`select name from app.menu_items where id = ${id} for update`;
    if (!item) throw new UserError("Dish not found.");
    const [{ dup }] = await tx`select exists(select 1 from app.menu_item_images where menu_item_id = ${id} and storage_path = ${path}) as dup`;
    if (dup) throw new UserError(`“${item.name}” already uses this photo.`);
    const [{ has, next }] = await tx`select coalesce(bool_or(is_cover), false) as has, coalesce(max(display_order), -1) + 1 as next from app.menu_item_images where menu_item_id = ${id}`;
    const cover = makeCover || !has;
    if (cover) await tx`update app.menu_item_images set is_cover = false where menu_item_id = ${id}`;
    await tx`insert into app.menu_item_images (menu_item_id, storage_path, alt_text, is_cover, is_real_photo, width, height, display_order, created_by)
             values (${id}, ${path}, ${alt}, ${cover}, false, ${photo.width}, ${photo.height}, ${next}, ${s.user.id})`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "menu.image_attach", resourceType: "menu_item", resourceId: id, metadata: { path, cover } });
  });
  invalidate("menu");
  // The library card may disappear from the "not on any dish" view, so show the result on the dish itself.
  redirect(`/admin/menu/${id}?saved=photo`);
});

export const imageAction = safeAction("menu.image", async (fd) => {
  const s = await requireAction("menu.manage");
  const imageId = z.uuid().parse(str(fd, "image_id"));
  const op = z.enum(["cover", "delete"]).parse(str(fd, "op"));
  const path = await db().begin(async (tx) => {
    const [img] = await tx`select menu_item_id, storage_path, is_cover from app.menu_item_images where id = ${imageId} for update`;
    if (!img) throw new UserError("That photo no longer exists. Reload the page.");
    if (op === "cover") {
      await tx`update app.menu_item_images set is_cover = false where menu_item_id = ${img.menu_item_id}`;
      await tx`update app.menu_item_images set is_cover = true where id = ${imageId}`;
    } else {
      await tx`delete from app.menu_item_images where id = ${imageId}`;
      if (img.is_cover) { // keep a cover so the website shows the next photo deliberately
        await tx`update app.menu_item_images set is_cover = true where id = (
                   select id from app.menu_item_images where menu_item_id = ${img.menu_item_id} order by display_order, created_at limit 1)`;
      }
    }
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `menu.image_${op}`, resourceType: "menu_item", resourceId: img.menu_item_id as string, metadata: { path: img.storage_path } });
    // Another dish may use the same library photo; only uploaded files are deleted.
    return img.storage_path as string;
  });
  if (op === "delete") await discardPhoto(path);
  invalidate("menu");
  return ok(op === "cover" ? "Cover photo set." : "Photo removed from this dish.");
});

export const outletAvailabilityAction = safeAction("menu.availability", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const reason = optStr(fd, "reason")?.slice(0, 300) ?? null;
  const outlets = await db()`select id, name from app.outlets where status <> 'archived'`;
  const prices = new Map<string, number | null>();
  for (const o of outlets) {
    const raw = str(fd, `price_${o.id}`).trim();
    if (!raw) { prices.set(o.id as string, null); continue; }
    let c: number;
    try { c = toCents(raw); } catch { throw new UserError(`${o.name}: "${raw}" isn't a valid price.`); }
    if (c < 0 || c > 100_000) throw new UserError(`${o.name}: the price must be between $0 and $1,000.`);
    prices.set(o.id as string, c);
  }
  const changed = await db().begin(async (tx) => {
    const names: string[] = [];
    for (const o of outlets) {
      const did = await setOutletItem(tx, { outletId: o.id as string, itemId: id, available: bool(fd, `outlet_${o.id}`), price: prices.get(o.id as string) ?? null,
        actor: s.user, reason: reason ?? "Outlet price set in admin" });
      if (did) names.push(o.name as string);
    }
    if (names.length && !reason) throw new UserError("You changed an outlet price — please give a short reason (e.g. 'Owner confirmed new price').");
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: names.length ? "menu.outlet_price_change" : "menu.outlet_availability", resourceType: "menu_item", resourceId: id,
      metadata: { priceChangedAt: names, reason } });
    return names;
  });
  invalidate("menu");
  return ok(changed.length ? `Saved. Outlet price changed at ${changed.join(", ")}; past sales are unchanged.` : "Outlet availability saved.");
});

export const saveMenuCategoryAction = safeAction("menu.category", async (fd) => {
  const s = await requireAction("menu.manage");
  const v = z.object({
    id: z.uuid().nullable(), name: z.string().trim().min(2).max(60), nameZh: z.string().trim().max(60).nullable(),
    description: z.string().trim().max(300).nullable(), displayOrder: z.coerce.number().int().min(0).max(999), isActive: z.boolean(),
    course: z.enum(["main", "side", "drink"]), rankByPopularity: z.boolean(),
  }).parse({ id: optStr(fd, "id"), name: str(fd, "name"), nameZh: optStr(fd, "name_zh"), description: optStr(fd, "description"), displayOrder: str(fd, "display_order") || "0", isActive: bool(fd, "is_active"),
    course: str(fd, "course") || "main", rankByPopularity: bool(fd, "rank_by_popularity") });
  if (v.id) {
    await db()`update app.menu_categories set name = ${v.name}, name_zh = ${v.nameZh}, description = ${v.description}, display_order = ${v.displayOrder}, is_active = ${v.isActive},
                      course = ${v.course}, rank_by_popularity = ${v.rankByPopularity} where id = ${v.id}`;
  } else {
    await db()`insert into app.menu_categories (slug, name, name_zh, description, display_order, is_active, course, rank_by_popularity)
               values (${slugify(v.name).slice(0, 60)}, ${v.name}, ${v.nameZh}, ${v.description}, ${v.displayOrder}, ${v.isActive}, ${v.course}, ${v.rankByPopularity})`;
  }
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: v.id ? "menu.category_update" : "menu.category_create", resourceType: "menu_category", resourceId: v.id, metadata: { name: v.name, active: v.isActive, course: v.course, rankByPopularity: v.rankByPopularity } });
  invalidate("menu");
  return ok(v.id ? "Category saved." : `Category "${v.name}" added.`);
});

const MENU_BULK = {
  publish: { set: { status: "published" }, done: "published" },
  draft: { set: { status: "draft" }, done: "moved to draft (hidden from the website)" },
  archive: { set: { status: "archived" }, done: "archived" },
  available: { set: { is_available: true }, done: "marked available" },
  unavailable: { set: { is_available: false }, done: "marked unavailable" },
  feature: { set: { is_featured: true }, done: "featured" },
  unfeature: { set: { is_featured: false }, done: "unfeatured" },
} as const;

/**
 * Row and bulk actions on the menu list. Archive is the "delete": items stay in the database so
 * past sales and price history keep pointing at them, and an archived item can be restored.
 */
export const menuBulkAction = safeBulk("menu", async (input) => {
  const s = await requireAction("menu.manage");
  const op = z.enum(Object.keys(MENU_BULK) as [keyof typeof MENU_BULK]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select m.id from app.menu_items m where ${menuFilters(sql, sp).where} limit ${limit}`);
  const { set, done } = MENU_BULK[op];
  const changed = await sql.begin(async (tx) => {
    const rows = await tx`update app.menu_items set ${tx(set as Record<string, unknown>)}, updated_by = ${s.user.id} where id = any(${ids}::uuid[]) returning id, name`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `menu.bulk_${op}`, resourceType: "menu_item",
      metadata: { count: rows.length, ids: rows.map((r) => r.id), names: rows.slice(0, 20).map((r) => r.name) } });
    return rows.length;
  });
  invalidate("menu", "promotions");
  return ok(`${plural(changed, "item")} ${done}.`);
});

/** Category row/bulk actions. Categories that still contain items can only be hidden, not deleted. */
export const menuCategoryBulkAction = safeBulk("menu_categories", async (input) => {
  const s = await requireAction("menu.manage");
  const op = z.enum(["hide", "show", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select c.id from app.menu_categories c where ${simpleFilters(sql, sp, "c").where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = op === "delete"
      ? await tx`delete from app.menu_categories c where id = any(${ids}::uuid[]) and not exists (select 1 from app.menu_items m where m.category_id = c.id) returning id, name`
      : await tx`update app.menu_categories set is_active = ${op === "show"} where id = any(${ids}::uuid[]) returning id, name`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `menu.category_bulk_${op}`, resourceType: "menu_category", metadata: { names: r.map((x) => x.name) } });
    return r;
  });
  invalidate("menu");
  const n = rows.length;
  const skipped = ids.length - n;
  return ok(`${n === 1 ? "1 category" : `${n} categories`} ${op === "delete" ? "deleted" : op === "hide" ? "hidden from the website" : "shown on the website"}.${skipped && op === "delete" ? ` ${skipped} kept because they still contain items (hide them instead).` : ""}`);
});
