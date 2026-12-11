"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { CONTENT_KEYS, CONTENT_SCHEMAS, type ContentKey } from "@/lib/content";
import { CONTENT_FIELDS, formToContent } from "@/lib/content-fields";
import { invalidate } from "@/lib/revalidate";
import { bool, optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { journeyFilters, pressFilters } from "@/lib/lists/journey";
import { pressDateFromParts } from "@/lib/press-date";
import { storePublicImage } from "@/lib/public-image";
import { deleteObject } from "@/lib/storage";

const keyOf = (fd: FormData) => z.enum(CONTENT_KEYS as [ContentKey, ...ContentKey[]]).parse(str(fd, "key"));

export const saveDraftAction = safeAction("content.draft", async (fd) => {
  const s = await requireAction("content.manage");
  const key = keyOf(fd);
  const data = CONTENT_SCHEMAS[key].parse(formToContent(CONTENT_FIELDS[key], fd));
  await db()`insert into app.content_entries (key, draft, draft_updated_by, draft_updated_at) values (${key}, ${db().json(data as never)}, ${s.user.id}, now())
             on conflict (key) do update set draft = excluded.draft, draft_updated_by = excluded.draft_updated_by, draft_updated_at = now()`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.save_draft", resourceType: "content", resourceId: key });
  return ok("Draft saved. Preview it below, then publish when ready.");
});

export const publishAction = safeAction("content.publish", async (fd) => {
  const s = await requireAction("content.manage");
  const key = keyOf(fd);
  const note = optStr(fd, "note");
  const v = await db().begin(async (tx) => {
    const [e] = await tx`select draft from app.content_entries where key = ${key} for update`;
    if (!e?.draft) throw new UserError("There's no draft to publish.");
    const data = CONTENT_SCHEMAS[key].parse(e.draft);
    const [{ n }] = await tx`select coalesce(max(version_no), 0) + 1 as n from app.content_versions where entry_key = ${key}`;
    await tx`insert into app.content_versions (entry_key, version_no, data, published_by, note) values (${key}, ${n}, ${tx.json(data as never)}, ${s.user.id}, ${note})`;
    await tx`update app.content_entries set published_version = ${n}, draft = null where key = ${key}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "content.publish", resourceType: "content", resourceId: key, metadata: { version: Number(n), note } });
    return Number(n);
  });
  invalidate("content");
  return ok(`Published as version ${v}. The website updates immediately.`);
});

export const revertAction = safeAction("content.revert", async (fd) => {
  const s = await requireAction("content.manage");
  const key = keyOf(fd);
  const version = z.coerce.number().int().positive().parse(str(fd, "version"));
  const v = await db().begin(async (tx) => {
    const [old] = await tx`select data from app.content_versions where entry_key = ${key} and version_no = ${version}`;
    if (!old) throw new UserError("Version not found.");
    const [{ n }] = await tx`select coalesce(max(version_no), 0) + 1 as n from app.content_versions where entry_key = ${key}`;
    // Reverting creates a NEW version with the old content, so history is never rewritten.
    await tx`insert into app.content_versions (entry_key, version_no, data, published_by, note) values (${key}, ${n}, ${tx.json(old.data as never)}, ${s.user.id}, ${`Reverted to version ${version}`})`;
    await tx`update app.content_entries set published_version = ${n} where key = ${key}`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "content.revert", resourceType: "content", resourceId: key, metadata: { to_version: version, new_version: Number(n) } });
    return Number(n);
  });
  invalidate("content");
  return ok(`Reverted — published as version ${v}.`);
});

export const discardDraftAction = safeAction("content.discard", async (fd) => {
  const s = await requireAction("content.manage");
  const key = keyOf(fd);
  await db()`update app.content_entries set draft = null where key = ${key}`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.discard_draft", resourceType: "content", resourceId: key });
  return ok("Draft discarded.");
});

// ---- Timeline, media features, social posts ----
const urlOrNull = z.url({ protocol: /^https$/ }).max(500).nullable();

export const saveTimelineAction = safeAction("content.timeline", async (fd) => {
  const s = await requireAction("content.manage");
  const id = optStr(fd, "id");
  const v = z.object({
    year: z.coerce.number().int().min(1900).max(2200), dateLabel: z.string().trim().max(40).nullable(), title: z.string().trim().min(2).max(140),
    body: z.string().trim().min(2).max(2000), sourceLabel: z.string().trim().max(120).nullable(), sourceUrl: urlOrNull,
    isVerified: z.boolean(), isPublished: z.boolean(), displayOrder: z.coerce.number().int().min(0).max(999),
    imageAlt: z.string().trim().max(200).nullable(), imageCaption: z.string().trim().max(200).nullable(), imageCredit: z.string().trim().max(120).nullable(),
    imageIsReal: z.boolean(), removeImage: z.boolean(),
  }).refine((x) => !x.isPublished || x.isVerified, { message: "Only verified entries can be published", path: ["isPublished"] }).parse({
    year: str(fd, "year"), dateLabel: optStr(fd, "date_label"), title: str(fd, "title"), body: str(fd, "body"), sourceLabel: optStr(fd, "source_label"),
    sourceUrl: optStr(fd, "source_url"), isVerified: bool(fd, "is_verified"), isPublished: bool(fd, "is_published"), displayOrder: str(fd, "display_order") || "0",
    imageAlt: optStr(fd, "image_alt"), imageCaption: optStr(fd, "image_caption"), imageCredit: optStr(fd, "image_credit"),
    imageIsReal: bool(fd, "image_is_real"), removeImage: bool(fd, "remove_image"),
  });
  const file = fd.get("image");
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && !v.imageIsReal) throw new UserError("Only real photographs of the stall, food or people can be used. Tick the box to confirm this is one.");
  if (hasFile && (!v.imageAlt || v.imageAlt.length < 3)) throw new UserError("Describe the photo for screen-reader users (alt text).");
  const existing = id ? (await db()`select image_path from app.timeline_entries where id = ${z.uuid().parse(id)}`)[0] : null;
  if (id && !existing) throw new UserError("This entry no longer exists.");
  const oldPath = (existing?.image_path as string | null) ?? null;
  if (oldPath && !hasFile && !v.removeImage && (!v.imageAlt || v.imageAlt.length < 3)) throw new UserError("The photo needs alt text (a short description).");
  const newPath = await storePublicImage(file, "journey");
  const imagePath = newPath ?? (v.removeImage ? null : oldPath);
  const img = imagePath
    ? { alt: v.imageAlt, caption: v.imageCaption, credit: v.imageCredit, real: true }
    : { alt: null, caption: null, credit: null, real: false };
  let savedId = id;
  try {
    if (id) {
      await db()`update app.timeline_entries set year = ${v.year}, date_label = ${v.dateLabel}, title = ${v.title}, body = ${v.body}, source_label = ${v.sourceLabel},
                 source_url = ${v.sourceUrl}, is_verified = ${v.isVerified}, is_published = ${v.isPublished}, display_order = ${v.displayOrder},
                 image_path = ${imagePath}, image_alt = ${img.alt}, image_caption = ${img.caption}, image_credit = ${img.credit}, image_is_real = ${img.real},
                 updated_by = ${s.user.id} where id = ${id}`;
    } else {
      const [r] = await db()`insert into app.timeline_entries (year, date_label, title, body, source_label, source_url, is_verified, is_published, display_order,
                   image_path, image_alt, image_caption, image_credit, image_is_real, updated_by)
                 values (${v.year}, ${v.dateLabel}, ${v.title}, ${v.body}, ${v.sourceLabel}, ${v.sourceUrl}, ${v.isVerified}, ${v.isPublished}, ${v.displayOrder},
                   ${imagePath}, ${img.alt}, ${img.caption}, ${img.credit}, ${img.real}, ${s.user.id}) returning id`;
      savedId = r.id as string;
    }
  } catch (e) {
    if (newPath) await deleteObject(newPath).catch(() => {});
    throw e;
  }
  if (oldPath && oldPath !== imagePath) await deleteObject(oldPath).catch(() => {});
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: id ? "content.timeline_update" : "content.timeline_create", resourceType: "timeline", resourceId: savedId,
    metadata: { year: v.year, title: v.title, published: v.isPublished, image: imagePath ? (newPath ? "uploaded" : "kept") : (oldPath ? "removed" : "none") } });
  invalidate("timeline");
  if (!id && fd.get("_from") === "list") return ok(`Journey entry “${v.title}” added.`, { href: `/admin/content/journey/${savedId}`, hrefLabel: "Edit" });
  return ok(id ? "Journey entry saved." : "Journey entry added.");
});

const intOrNull = (min: number, max: number) => z.preprocess((x) => (x === "" || x == null ? null : x), z.coerce.number().int().min(min).max(max).nullable());

export const saveMediaAction = safeAction("content.media", async (fd) => {
  const s = await requireAction("content.manage");
  const id = optStr(fd, "id");
  const v = z.object({
    publication: z.string().trim().min(2).max(120), title: z.string().trim().min(2).max(200), url: z.url({ protocol: /^https?$/ }).max(500),
    year: intOrNull(1990, 2200), month: intOrNull(1, 12), day: intOrNull(1, 31), dateVerified: z.boolean(),
    summary: z.string().trim().max(600).nullable(), isPublished: z.boolean(), displayOrder: z.coerce.number().int().min(0).max(999),
    logoAlt: z.string().trim().max(120).nullable(), removeLogo: z.boolean(),
    thumbAlt: z.string().trim().max(200).nullable(), thumbPermission: z.string().trim().max(300).nullable(), removeThumb: z.boolean(),
  }).parse({
    publication: str(fd, "publication"), title: str(fd, "title"), url: str(fd, "url"), year: str(fd, "year"), month: str(fd, "month"), day: str(fd, "day"),
    dateVerified: bool(fd, "date_verified"), summary: optStr(fd, "summary"), isPublished: bool(fd, "is_published"), displayOrder: str(fd, "display_order") || "0",
    logoAlt: optStr(fd, "logo_alt"), removeLogo: bool(fd, "remove_logo"),
    thumbAlt: optStr(fd, "thumbnail_alt"), thumbPermission: optStr(fd, "thumbnail_permission"), removeThumb: bool(fd, "remove_thumbnail"),
  });
  const d = pressDateFromParts(v.year, v.month, v.day);
  if ("error" in d) throw new UserError(d.error);
  if (v.dateVerified && !d.date) throw new UserError("Enter the date before marking it verified.");
  const logoFile = fd.get("logo"), thumbFile = fd.get("thumbnail");
  const hasLogo = logoFile instanceof File && logoFile.size > 0, hasThumb = thumbFile instanceof File && thumbFile.size > 0;
  const existing = id ? (await db()`select logo_path, thumbnail_path from app.media_features where id = ${z.uuid().parse(id)}`)[0] : null;
  if (id && !existing) throw new UserError("This feature no longer exists.");
  const oldLogo = (existing?.logo_path as string | null) ?? null, oldThumb = (existing?.thumbnail_path as string | null) ?? null;
  const keepsLogo = hasLogo || (oldLogo && !v.removeLogo);
  const keepsThumb = hasThumb || (oldThumb && !v.removeThumb);
  if (keepsLogo && (!v.logoAlt || v.logoAlt.length < 3)) throw new UserError("Add alt text for the logo (usually the publication's name).");
  if (keepsThumb && (!v.thumbAlt || v.thumbAlt.length < 3)) throw new UserError("Describe the thumbnail for screen-reader users (alt text).");
  if (keepsThumb && (!v.thumbPermission || v.thumbPermission.length < 3))
    throw new UserError("Record why the thumbnail may be shown (e.g. “our own photo” or “publisher gave permission on …”). Images from the article itself need the publisher's permission.");
  const newLogo = await storePublicImage(logoFile, "press");
  let newThumb: string | null = null;
  try { newThumb = await storePublicImage(thumbFile, "press"); } catch (e) { if (newLogo) await deleteObject(newLogo).catch(() => {}); throw e; }
  const logo = newLogo ?? (v.removeLogo ? null : oldLogo);
  const thumb = newThumb ?? (v.removeThumb ? null : oldThumb);
  const year = v.year;
  let savedId = id;
  try {
    const vals = {
      publication: v.publication, title: v.title, url: v.url, year, published_on: d.date, date_precision: d.precision, date_verified: v.dateVerified,
      summary: v.summary, is_published: v.isPublished, display_order: v.displayOrder,
      logo_path: logo, logo_alt: logo ? v.logoAlt : null,
      thumbnail_path: thumb, thumbnail_alt: thumb ? v.thumbAlt : null, thumbnail_permission: thumb ? v.thumbPermission : null, updated_by: s.user.id,
    };
    if (id) await db()`update app.media_features set ${db()(vals)} where id = ${id}`;
    else savedId = (await db()`insert into app.media_features ${db()(vals)} returning id`)[0].id as string;
  } catch (e) {
    for (const p of [newLogo, newThumb]) if (p) await deleteObject(p).catch(() => {});
    throw e;
  }
  for (const [o, n] of [[oldLogo, logo], [oldThumb, thumb]] as const) if (o && o !== n && o.startsWith("public/")) await deleteObject(o).catch(() => {});
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: id ? "content.media_update" : "content.media_create", resourceType: "media_feature", resourceId: savedId,
    metadata: { publication: v.publication, date: d.date, precision: d.precision, verified: v.dateVerified, published: v.isPublished, logo: Boolean(logo), thumbnail: Boolean(thumb) } });
  invalidate("timeline");
  if (!id && fd.get("_from") === "list") return ok(`Feature “${v.title}” added.`, { href: `/admin/content/press/${savedId}`, hrefLabel: "Edit" });
  return ok(id ? "Feature saved." : "Feature added.");
});

export const journeyBulkAction = safeBulk("journey", async (input) => {
  const s = await requireAction("content.manage");
  const op = z.enum(["publish", "hide", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select t.id from app.timeline_entries t where ${journeyFilters(sql, sp).where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = op === "delete"
      ? await tx`delete from app.timeline_entries where id = any(${ids}::uuid[]) returning id, title, image_path`
      : op === "publish"
        ? await tx`update app.timeline_entries set is_published = true, updated_by = ${s.user.id} where id = any(${ids}::uuid[]) and is_verified returning id, title, image_path`
        : await tx`update app.timeline_entries set is_published = false, updated_by = ${s.user.id} where id = any(${ids}::uuid[]) returning id, title, image_path`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `content.timeline_bulk_${op}`, resourceType: "timeline", metadata: { titles: r.map((x) => x.title) } });
    return r;
  });
  if (op === "delete") for (const r of rows) if (r.image_path) await deleteObject(r.image_path as string).catch(() => {});
  invalidate("timeline");
  const n = rows.length, skipped = ids.length - n;
  const noun = plural(n, "entry").replace("entrys", "entries");
  return ok(`${noun} ${op === "delete" ? "deleted" : op === "publish" ? "published" : "hidden from the website"}.${skipped && op === "publish" ? ` ${skipped} not published because they aren't marked verified.` : ""}`);
});

export const pressBulkAction = safeBulk("press", async (input) => {
  const s = await requireAction("content.manage");
  const op = z.enum(["publish", "hide", "delete"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select m.id from app.media_features m where ${pressFilters(sql, sp).where} limit ${limit}`);
  const rows = await sql.begin(async (tx) => {
    const r = op === "delete"
      ? await tx`delete from app.media_features where id = any(${ids}::uuid[]) returning id, title, logo_path, thumbnail_path`
      : await tx`update app.media_features set is_published = ${op === "publish"}, updated_by = ${s.user.id} where id = any(${ids}::uuid[]) returning id, title, logo_path, thumbnail_path`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `content.media_bulk_${op}`, resourceType: "media_feature", metadata: { titles: r.map((x) => x.title) } });
    return r;
  });
  if (op === "delete") for (const r of rows) for (const p of [r.logo_path, r.thumbnail_path]) if (typeof p === "string" && p.startsWith("public/")) await deleteObject(p).catch(() => {});
  invalidate("timeline");
  const n = rows.length;
  return ok(`${plural(n, "feature")} ${op === "delete" ? "deleted" : op === "publish" ? "published" : "hidden from the website"}.`);
});

export const saveSocialAction = safeAction("content.social", async (fd) => {
  const s = await requireAction("content.manage");
  const id = optStr(fd, "id");
  if (bool(fd, "delete") && id) {
    await db()`delete from app.social_posts where id = ${z.uuid().parse(id)}`;
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.social_delete", resourceType: "social_post", resourceId: id });
    invalidate("timeline");
    return ok("Removed.");
  }
  const v = z.object({
    platform: z.enum(["instagram", "facebook"]),
    postUrl: z.url({ protocol: /^https$/ }).max(500).refine((u) => /^https:\/\/(www\.)?(instagram\.com|facebook\.com)\//.test(u), "Must be an instagram.com or facebook.com link"),
    caption: z.string().trim().max(300).nullable(), isPublished: z.boolean(),
  }).parse({ platform: str(fd, "platform"), postUrl: str(fd, "post_url"), caption: optStr(fd, "caption"), isPublished: bool(fd, "is_published") });
  await db()`insert into app.social_posts (platform, post_url, caption, is_published, created_by) values (${v.platform}, ${v.postUrl}, ${v.caption}, ${v.isPublished}, ${s.user.id})`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.social_create", resourceType: "social_post", metadata: { platform: v.platform } });
  invalidate("timeline");
  return ok("Post link added.");
});
