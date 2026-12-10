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
  if (bool(fd, "delete") && id) {
    await db()`delete from app.timeline_entries where id = ${z.uuid().parse(id)}`;
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.timeline_delete", resourceType: "timeline", resourceId: id });
    invalidate("timeline");
    return ok("Timeline entry deleted.");
  }
  const v = z.object({
    year: z.coerce.number().int().min(1900).max(2200), dateLabel: z.string().trim().max(40).nullable(), title: z.string().trim().min(2).max(140),
    body: z.string().trim().min(2).max(2000), sourceLabel: z.string().trim().max(120).nullable(), sourceUrl: urlOrNull,
    isVerified: z.boolean(), isPublished: z.boolean(), displayOrder: z.coerce.number().int().min(0).max(999),
  }).refine((x) => !x.isPublished || x.isVerified, { message: "Only verified entries can be published", path: ["isPublished"] }).parse({
    year: str(fd, "year"), dateLabel: optStr(fd, "date_label"), title: str(fd, "title"), body: str(fd, "body"), sourceLabel: optStr(fd, "source_label"),
    sourceUrl: optStr(fd, "source_url"), isVerified: bool(fd, "is_verified"), isPublished: bool(fd, "is_published"), displayOrder: str(fd, "display_order") || "0",
  });
  if (id) {
    await db()`update app.timeline_entries set year = ${v.year}, date_label = ${v.dateLabel}, title = ${v.title}, body = ${v.body}, source_label = ${v.sourceLabel},
               source_url = ${v.sourceUrl}, is_verified = ${v.isVerified}, is_published = ${v.isPublished}, display_order = ${v.displayOrder}, updated_by = ${s.user.id}
               where id = ${z.uuid().parse(id)}`;
  } else {
    await db()`insert into app.timeline_entries (year, date_label, title, body, source_label, source_url, is_verified, is_published, display_order, updated_by)
               values (${v.year}, ${v.dateLabel}, ${v.title}, ${v.body}, ${v.sourceLabel}, ${v.sourceUrl}, ${v.isVerified}, ${v.isPublished}, ${v.displayOrder}, ${s.user.id})`;
  }
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: id ? "content.timeline_update" : "content.timeline_create", resourceType: "timeline", resourceId: id, metadata: { year: v.year, title: v.title, published: v.isPublished } });
  invalidate("timeline");
  return ok("Timeline saved.");
});

export const saveMediaAction = safeAction("content.media", async (fd) => {
  const s = await requireAction("content.manage");
  const id = optStr(fd, "id");
  if (bool(fd, "delete") && id) {
    await db()`delete from app.media_features where id = ${z.uuid().parse(id)}`;
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.media_delete", resourceType: "media_feature", resourceId: id });
    invalidate("timeline");
    return ok("Removed.");
  }
  const v = z.object({
    publication: z.string().trim().min(2).max(120), title: z.string().trim().min(2).max(200), url: z.url({ protocol: /^https?$/ }).max(500),
    year: z.coerce.number().int().min(1990).max(2200).nullable(), summary: z.string().trim().max(600).nullable(), isPublished: z.boolean(),
  }).parse({ publication: str(fd, "publication"), title: str(fd, "title"), url: str(fd, "url"), year: optStr(fd, "year"), summary: optStr(fd, "summary"), isPublished: bool(fd, "is_published") });
  if (id) await db()`update app.media_features set publication = ${v.publication}, title = ${v.title}, url = ${v.url}, year = ${v.year}, summary = ${v.summary}, is_published = ${v.isPublished} where id = ${z.uuid().parse(id)}`;
  else await db()`insert into app.media_features (publication, title, url, year, summary, is_published) values (${v.publication}, ${v.title}, ${v.url}, ${v.year}, ${v.summary}, ${v.isPublished})`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "content.media_save", resourceType: "media_feature", resourceId: id, metadata: { publication: v.publication } });
  invalidate("timeline");
  return ok("Saved.");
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
