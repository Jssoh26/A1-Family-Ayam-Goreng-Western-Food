"use server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { encrypt } from "@/lib/crypto";
import { INSTAGRAM_TAG, MAX_FEATURED_EMBEDS, shortcodeFrom, syncInstagramAccount, whoAmI } from "@/lib/instagram";
import { instagramFilters } from "@/lib/lists/instagram";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { safeAction, str, UserError } from "@/lib/safe-action";

const refresh = () => revalidateTag(INSTAGRAM_TAG, { expire: 0 });

/**
 * Stores a long-lived access token for one account after checking, with Instagram,
 * that it belongs to that account. The token is encrypted and never shown again.
 */
export const connectInstagramAction = safeAction("instagram.connect", async (fd) => {
  const s = await requireAction("content.manage");
  const id = z.uuid().parse(str(fd, "account_id"));
  const token = str(fd, "token").replace(/\s+/g, "");
  if (token.length < 20 || token.length > 1000 || !/^[A-Za-z0-9._|-]+$/.test(token)) throw new UserError("That doesn't look like an Instagram access token.");
  const [acct] = await db()`select username from app.instagram_accounts where id = ${id}`;
  if (!acct) throw new UserError("Unknown account.");
  const me = await whoAmI(token);
  if (!me.ok) throw new UserError(me.code === "network" ? "Couldn't reach Instagram to check the token. Nothing was saved; try again in a moment."
    : me.code === "token_expired" ? "Instagram says this token is invalid or expired. Nothing was saved; generate a new one." : `${me.message} Nothing was saved.`);
  if (me.data.username !== acct.username) throw new UserError(`That token belongs to @${me.data.username}, not @${acct.username}.`);
  await db()`update app.instagram_accounts set token_ciphertext = ${encrypt(token)}, ig_user_id = ${me.data.userId}, token_refreshed_at = now(),
               token_expires_at = null, is_active = true, last_error = null, last_error_code = null where id = ${id}`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "instagram.connect", resourceType: "instagram_account", resourceId: id, metadata: { username: acct.username } });
  const sync = await syncInstagramAccount(id);
  refresh();
  return ok(sync.ok ? `@${acct.username} connected. ${plural(sync.data.fetched, "post")} fetched.` : `@${acct.username} connected, but the first sync failed: ${sync.message}`);
});

export const disconnectInstagramAction = safeAction("instagram.disconnect", async (fd) => {
  const s = await requireAction("content.manage");
  const id = z.uuid().parse(str(fd, "account_id"));
  const [a] = await db()`update app.instagram_accounts set token_ciphertext = null, token_expires_at = null, token_refreshed_at = null
                           where id = ${id} returning username`;
  if (!a) throw new UserError("Unknown account.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "instagram.disconnect", resourceType: "instagram_account", resourceId: id, metadata: { username: a.username } });
  return ok(`@${a.username} disconnected. Its posts stay on the website until you hide them.`);
});

export const toggleInstagramAccountAction = safeAction("instagram.account_toggle", async (fd) => {
  const s = await requireAction("content.manage");
  const id = z.uuid().parse(str(fd, "account_id"));
  const active = str(fd, "active") === "1";
  const [a] = await db()`update app.instagram_accounts set is_active = ${active} where id = ${id} returning username`;
  if (!a) throw new UserError("Unknown account.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: active ? "instagram.account_show" : "instagram.account_hide", resourceType: "instagram_account", resourceId: id });
  refresh();
  return ok(active ? `@${a.username} is shown on the website.` : `@${a.username} and its posts are hidden from the website.`);
});

export const syncInstagramAction = safeAction("instagram.sync", async () => {
  const s = await requireAction("content.manage");
  const accounts = await db()`select id, username from app.instagram_accounts where token_ciphertext is not null order by display_order`;
  if (!accounts.length) throw new UserError("No account is connected yet. Paste an access token below first.");
  const results = [];
  for (const a of accounts) results.push({ username: a.username as string, r: await syncInstagramAccount(a.id as string) });
  refresh();
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "instagram.sync", resourceType: "integration",
    metadata: { results: results.map((x) => (x.r.ok ? { ...x.r.data, ok: true } : { username: x.username, ok: false, code: x.r.code })) } });
  const bad = results.filter((x) => !x.r.ok);
  if (bad.length === results.length) throw new UserError(bad.map((x) => `@${x.username}: ${x.r.ok ? "" : x.r.message}`).join(" "));
  const summary = results.filter((x) => x.r.ok).map((x) => x.r.ok ? `@${x.username}: ${x.r.data.added} new, ${x.r.data.updated} updated, ${x.r.data.removed} removed` : "").join("; ");
  return ok(bad.length ? `${summary}. ${bad.map((x) => `@${x.username}`).join(", ")} failed — see below.` : `Synced. ${summary}.`);
});

export const setInstagramPriorityAction = safeAction("instagram.priority", async (fd) => {
  const s = await requireAction("content.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const priority = z.coerce.number().int().min(0).max(100).safeParse(str(fd, "priority"));
  if (!priority.success) throw new UserError("Priority must be a whole number from 0 to 100.");
  const [p] = await db()`update app.instagram_posts set priority = ${priority.data} where id = ${id} returning shortcode`;
  if (!p) throw new UserError("That post no longer exists.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "instagram.priority", resourceType: "instagram_post", resourceId: id, metadata: { priority: priority.data } });
  refresh();
  return ok(`Priority set to ${priority.data}.`);
});

export const instagramBulkAction = safeBulk("instagram", async (input) => {
  const s = await requireAction("content.manage");
  const op = z.enum(["hide", "show", "feature", "unfeature"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select p.id from app.instagram_posts p join app.instagram_accounts a on a.id = p.account_id where ${instagramFilters(sql, sp).where} limit ${limit}`);
  const set = op === "hide" ? sql`is_hidden = true` : op === "show" ? sql`is_hidden = false` : sql`is_featured = ${op === "feature"}`;
  const n = await sql.begin(async (tx) => {
    const r = await tx`update app.instagram_posts set ${set} where id = any(${ids}::uuid[]) returning id`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `instagram.bulk_${op}`, resourceType: "instagram_post", metadata: { count: r.length } });
    return r.length;
  });
  refresh();
  return ok(`${plural(n, "post")} ${{ hide: "hidden from the website", show: "shown on the website", feature: "featured", unfeature: "no longer featured" }[op]}.`);
});

/**
 * Featured posts: Instagram post or Reel links (one per line, best first). They are
 * shown with Instagram's official embed, so any public post works, including
 * collaborations and posts by visitors. Synced posts with the same link are marked featured.
 */
export const setFeaturedInstagramAction = safeAction("instagram.featured", async (fd) => {
  const s = await requireAction("content.manage");
  const lines = str(fd, "links").split(/\s+/).map((l) => l.trim()).filter(Boolean);
  const codes: string[] = [];
  for (const line of lines) {
    const code = shortcodeFrom(line.split("?")[0].replace(/^http:/, "https:").replace("://instagram.com", "://www.instagram.com"));
    if (!code) throw new UserError(`“${line.slice(0, 60)}” isn't an Instagram post or Reel link (it should look like https://www.instagram.com/p/… or /reel/…).`);
    if (!codes.includes(code)) codes.push(code);
  }
  if (codes.length > MAX_FEATURED_EMBEDS) throw new UserError(`Feature at most ${MAX_FEATURED_EMBEDS} posts.`);
  const sql = db();
  await sql.begin(async (tx) => {
    await tx`insert into app.site_settings (key, value, is_public, is_verified, description, updated_by)
             values ('instagram.featured_shortcodes', ${tx.json(codes)}, true, true, 'Featured Instagram posts (official embed)', ${s.user.id})
             on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`;
    await tx`update app.instagram_posts set is_featured = (shortcode = any(${codes}::text[])) where is_featured <> (shortcode = any(${codes}::text[]))`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "instagram.featured", resourceType: "setting", resourceId: "instagram.featured_shortcodes", metadata: { count: codes.length } });
  });
  refresh();
  return ok(codes.length ? `${codes.length} featured post${codes.length === 1 ? "" : "s"} saved.` : "No posts are featured now.");
});
