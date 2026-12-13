import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import { logError, logInfo } from "./log";
import { deleteObject, putObject, sniffMime } from "./storage";

// Instagram posts via the official Instagram API (Instagram Login, graph.instagram.com).
//
// - Nothing is scraped. An admin pastes a long-lived access token generated in the
//   Meta App Dashboard for each professional account; it is encrypted at rest
//   (AES-256-GCM) and never sent back to the browser.
// - A scheduled job (and the admin "Sync now" button) fetches the latest posts,
//   stores them deduplicated on Instagram's media id, copies the image locally
//   (Instagram's CDN links expire), and marks posts that disappeared as removed,
//   deleting their stored image.
// - Like/comment counts come only from the API. Nothing is estimated.
// - On any error (expired token, rate limit, network) the last good posts stay up.
//
// The base URL is unversioned on purpose: Graph then uses the oldest supported
// version, so the integration doesn't stop when a pinned version is retired.

export const IG_BASE = "https://graph.instagram.com";
export const INSTAGRAM_TAG = "instagram";
export const MAX_POSTS_PER_ACCOUNT = 50;
const PAGE_LIMIT = 25;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_DOWNLOADS_PER_SYNC = 30;
/** Long-lived tokens last ~60 days and can be refreshed once they're a day old. */
const REFRESH_AFTER_DAYS = 3;

export type IgErrorCode = "not_connected" | "token_expired" | "rate_limited" | "permission" | "wrong_account" | "bad_response" | "network";
export type IgResult<T> = { ok: true; data: T } | { ok: false; code: IgErrorCode; message: string };

export const IG_MESSAGES: Record<IgErrorCode, string> = {
  not_connected: "Not connected yet: paste an access token for this account.",
  token_expired: "The access token has expired or was revoked. Generate a new one in the Meta App Dashboard and connect again.",
  rate_limited: "Instagram's rate limit was reached. The posts already on the website are kept; the next sync will try again.",
  permission: "Instagram refused the request (the token is missing the instagram_business_basic permission, or the account isn't a professional account).",
  wrong_account: "That token belongs to a different Instagram account.",
  bad_response: "Instagram returned an unexpected response.",
  network: "Couldn't reach Instagram. The next sync will try again.",
};

export interface IgMedia {
  id: string;
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  permalink: string;
  shortcode: string | null;
  caption: string | null;
  postedAt: string;
  imageUrl: string | null; // media_url for images/albums, thumbnail_url for videos
  /** Videos only: Instagram's playable file (a signed CDN link that expires; refreshed by each sync). */
  videoUrl: string | null;
  /** FEED, REELS, … when Instagram reports it (used to label Reels). */
  productType: string | null;
  likeCount: number | null;
  commentsCount: number | null;
}

const err = <T>(code: IgErrorCode, extra?: string): IgResult<T> => ({ ok: false, code, message: extra ? `${IG_MESSAGES[code]} (${extra})` : IG_MESSAGES[code] });

/** Pure: shortcode from a post/reel permalink. */
export function shortcodeFrom(permalink: string): string | null {
  const m = /^https:\/\/www\.instagram\.com\/(?:[a-z0-9._]+\/)?(?:p|reel|tv)\/([A-Za-z0-9_-]{5,40})\/?/.exec(permalink);
  return m ? m[1] : null;
}

/** Pure: one media object from the API, or null if it's unusable. */
export function parseMedia(raw: unknown): IgMedia | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const id = typeof x.id === "string" && /^\d{1,40}$/.test(x.id) ? x.id : null;
  const type = x.media_type === "IMAGE" || x.media_type === "VIDEO" || x.media_type === "CAROUSEL_ALBUM" ? x.media_type : null;
  const permalink = typeof x.permalink === "string" && /^https:\/\/www\.instagram\.com\//.test(x.permalink) ? x.permalink : null;
  const ts = typeof x.timestamp === "string" ? new Date(x.timestamp) : null;
  if (!id || !type || !permalink || !ts || Number.isNaN(ts.getTime())) return null;
  const url = type === "VIDEO" ? x.thumbnail_url : x.media_url;
  const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
  return {
    id, mediaType: type, permalink, shortcode: shortcodeFrom(permalink),
    caption: typeof x.caption === "string" && x.caption.trim() ? x.caption.trim().slice(0, 2200) : null,
    postedAt: ts.toISOString(),
    imageUrl: typeof url === "string" && url.startsWith("https://") ? url : null,
    videoUrl: type === "VIDEO" && typeof x.media_url === "string" && isInstagramCdn(x.media_url) ? x.media_url : null,
    productType: typeof x.media_product_type === "string" && /^[A-Z_]{2,20}$/.test(x.media_product_type) ? x.media_product_type : null,
    likeCount: count(x.like_count), commentsCount: count(x.comments_count),
  };
}

/** Pure: maps a Graph API error to our codes. */
export function classifyError(status: number, body: unknown): IgErrorCode {
  const e = (body && typeof body === "object" ? (body as Record<string, unknown>).error : null) as Record<string, unknown> | null;
  const code = typeof e?.code === "number" ? e.code : null;
  if (code === 190 || status === 401) return "token_expired";
  if (status === 429 || code === 4 || code === 17 || code === 32 || code === 613) return "rate_limited";
  if (code === 10 || code === 200 || (code !== null && code >= 200 && code < 300) || status === 403) return "permission";
  return "bad_response";
}

async function igGet<T = Record<string, unknown>>(url: string, fetchImpl: typeof fetch): Promise<IgResult<T>> {
  try {
    const res = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || (body as Record<string, unknown>).error) return err(classifyError(res.status, body), `HTTP ${res.status}`);
    return { ok: true, data: body as T };
  } catch (e) {
    logError("instagram.fetch", e); // the URL holds the token, so it's never logged
    return err("network");
  }
}

const withToken = (url: string, token: string) => `${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`;

/** Checks a pasted token and returns the account it belongs to. */
export async function whoAmI(token: string, fetchImpl: typeof fetch = fetch): Promise<IgResult<{ userId: string; username: string }>> {
  const r = await igGet(withToken(`${IG_BASE}/me?fields=user_id,username`, token), fetchImpl);
  if (!r.ok) return r;
  const userId = r.data.user_id ?? r.data.id;
  if (typeof r.data.username !== "string" || (typeof userId !== "string" && typeof userId !== "number")) return err("bad_response");
  return { ok: true, data: { userId: String(userId), username: r.data.username.toLowerCase() } };
}

/** Fetches up to MAX_POSTS_PER_ACCOUNT recent posts. `complete` is true when we reached the end of the account. */
export async function fetchRecentMedia(token: string, fetchImpl: typeof fetch = fetch): Promise<IgResult<{ media: IgMedia[]; complete: boolean }>> {
  const fields = "id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp,like_count,comments_count";
  let url: string | null = withToken(`${IG_BASE}/me/media?fields=${fields}&limit=${PAGE_LIMIT}`, token);
  const media: IgMedia[] = [];
  let complete = false;
  while (url && media.length < MAX_POSTS_PER_ACCOUNT) {
    const r: IgResult<{ data?: unknown[]; paging?: { next?: string } }> = await igGet(url, fetchImpl);
    if (!r.ok) return r;
    if (!Array.isArray(r.data.data)) return err("bad_response");
    for (const raw of r.data.data) { const m = parseMedia(raw); if (m) media.push(m); }
    const next: unknown = r.data.paging?.next;
    // Only follow pagination links that point back at the API.
    url = typeof next === "string" && next.startsWith(`${IG_BASE}/`) ? next : null;
    if (!url) complete = true;
  }
  return { ok: true, data: { media: media.slice(0, MAX_POSTS_PER_ACCOUNT), complete } };
}

/** Only Instagram/Facebook CDN hosts are fetched, so a tampered response can't make us request arbitrary URLs. */
export function isInstagramCdn(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (/(^|\.)cdninstagram\.com$/.test(u.hostname) || /(^|\.)fbcdn\.net$/.test(u.hostname));
  } catch { return false; }
}

async function storeImage(mediaId: string, url: string, fetchImpl: typeof fetch): Promise<string | null> {
  if (!isInstagramCdn(url)) return null;
  try {
    const res = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(15_000), redirect: "error" });
    if (!res.ok) return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_IMAGE_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return null;
    const mime = sniffMime(buf);
    const ext = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : null;
    if (!ext) return null;
    const p = `public/instagram/${mediaId}.${ext}`;
    await putObject(p, buf, mime!);
    return p;
  } catch (e) {
    logError("instagram.image", e, { mediaId });
    return null;
  }
}

/** Records a failed attempt (keeping existing posts) and returns the error. */
async function failed<T>(accountId: string, code: IgErrorCode, extra?: string, r?: IgResult<unknown>): Promise<IgResult<T>> {
  const e = r && !r.ok ? r : (err<T>(code, extra) as { ok: false; code: IgErrorCode; message: string });
  await db()`update app.instagram_accounts set last_sync_at = now(), last_error = ${e.message}, last_error_code = ${e.code} where id = ${accountId}`;
  return e;
}

export interface SyncSummary { username: string; fetched: number; added: number; updated: number; removed: number; images: number }

/** Syncs one account. Existing posts are never deleted on failure. */
export async function syncInstagramAccount(accountId: string, fetchImpl: typeof fetch = fetch): Promise<IgResult<SyncSummary>> {
  const sql = db();
  const [acct] = await sql`select id, username, token_ciphertext from app.instagram_accounts where id = ${accountId}`;
  if (!acct) return err("bad_response", "unknown account");
  if (!acct.token_ciphertext) return failed(accountId, "not_connected");
  let token: string;
  try { token = decrypt(acct.token_ciphertext as string); } catch { return failed(accountId, "token_expired", "stored token can't be read"); }

  const r = await fetchRecentMedia(token, fetchImpl);
  if (!r.ok) return failed(accountId, r.code, undefined, r);

  const featuredRow = await sql`select value from app.site_settings where key = 'instagram.featured_shortcodes'`;
  const featured = new Set(featuredCodes(featuredRow[0]?.value));

  const { media, complete } = r.data;
  let added = 0, updated = 0;
  for (const m of media) {
    const [row] = await sql`
      insert into app.instagram_posts (account_id, ig_media_id, permalink, shortcode, media_type, product_type, caption, posted_at, like_count, comments_count, metrics_at,
                                       is_featured, video_url, video_url_at)
      values (${accountId}, ${m.id}, ${m.permalink}, ${m.shortcode}, ${m.mediaType}, ${m.productType}, ${m.caption}, ${m.postedAt}, ${m.likeCount}, ${m.commentsCount},
              ${m.likeCount !== null || m.commentsCount !== null ? new Date() : null}, ${m.shortcode !== null && featured.has(m.shortcode)},
              ${m.videoUrl}, ${m.videoUrl ? new Date() : null})
      on conflict (ig_media_id) do update set
        permalink = excluded.permalink, shortcode = excluded.shortcode, media_type = excluded.media_type, product_type = excluded.product_type, caption = excluded.caption,
        like_count = excluded.like_count, comments_count = excluded.comments_count, metrics_at = excluded.metrics_at,
        video_url = excluded.video_url, video_url_at = excluded.video_url_at,
        last_seen_at = now(), removed_at = null
      returning (xmax = 0) as inserted`;
    if (row.inserted) added++; else updated++;
  }

  // Copy images we don't have yet (a few per run, newest first).
  const needImage = await sql`select ig_media_id from app.instagram_posts where account_id = ${accountId} and image_path is null and removed_at is null order by posted_at desc limit ${MAX_DOWNLOADS_PER_SYNC}`;
  const urls = new Map(media.map((m) => [m.id, m.imageUrl]));
  let images = 0;
  for (const n of needImage) {
    const url = urls.get(n.ig_media_id as string);
    if (!url) continue;
    const p = await storeImage(n.ig_media_id as string, url, fetchImpl);
    if (p) { await sql`update app.instagram_posts set image_path = ${p} where ig_media_id = ${n.ig_media_id}`; images++; }
  }

  // Posts no longer returned were deleted or archived on Instagram. We only judge posts
  // inside the window we actually fetched, unless we reached the end of the account.
  // An empty response is never treated as "everything was deleted".
  const ids = media.map((m) => m.id);
  const oldest = media.reduce((a, m) => (m.postedAt < a ? m.postedAt : a), media[0]?.postedAt ?? "");
  const gone = media.length
    ? await sql`with old as (
                  select id, image_path from app.instagram_posts
                   where account_id = ${accountId} and removed_at is null and not (ig_media_id = any(${ids}::text[]))
                     and (${complete} or posted_at >= ${oldest})
                   for update)
                update app.instagram_posts p set removed_at = now(), image_path = null from old where p.id = old.id
                returning old.image_path as old_path`
    : [];
  for (const g of gone) if (typeof g.old_path === "string") await deleteObject(g.old_path).catch(() => {});

  await sql`update app.instagram_accounts set last_sync_at = now(), last_success_at = now(), last_error = null, last_error_code = null where id = ${accountId}`;
  const summary = { username: acct.username as string, fetched: media.length, added, updated, removed: gone.length, images };
  logInfo("instagram.sync", summary);
  return { ok: true, data: summary };
}

/** Refreshes a long-lived token once it's a few days old, extending it to ~60 days. */
export async function refreshTokenIfDue(accountId: string, fetchImpl: typeof fetch = fetch): Promise<IgResult<{ refreshed: boolean }>> {
  const sql = db();
  const [a] = await sql`select token_ciphertext, token_refreshed_at from app.instagram_accounts where id = ${accountId}`;
  if (!a?.token_ciphertext) return err("not_connected");
  const last = a.token_refreshed_at ? new Date(a.token_refreshed_at as string).getTime() : 0;
  if (Date.now() - last < REFRESH_AFTER_DAYS * 86400_000) return { ok: true, data: { refreshed: false } };
  let token: string;
  try { token = decrypt(a.token_ciphertext as string); } catch { return err("token_expired", "stored token can't be read"); }
  const r = await igGet(withToken(`${IG_BASE}/refresh_access_token?grant_type=ig_refresh_token`, token), fetchImpl);
  if (!r.ok) return r.code === "token_expired" ? failed(accountId, r.code, undefined, r) : r;
  const next = r.data.access_token, ttl = r.data.expires_in;
  if (typeof next !== "string" || next.length < 20) return err("bad_response");
  const expires = typeof ttl === "number" && ttl > 0 ? new Date(Date.now() + ttl * 1000) : null;
  await sql`update app.instagram_accounts set token_ciphertext = ${encrypt(next)}, token_expires_at = ${expires}, token_refreshed_at = now() where id = ${accountId}`;
  return { ok: true, data: { refreshed: true } };
}

/** Scheduled job: refresh tokens that are due, then sync every connected, active account. */
export async function runInstagramSync(fetchImpl: typeof fetch = fetch) {
  const accounts = await db()`select id, username from app.instagram_accounts where is_active and token_ciphertext is not null order by display_order`;
  const results = [];
  for (const a of accounts) {
    const refresh = await refreshTokenIfDue(a.id as string, fetchImpl);
    const sync = await syncInstagramAccount(a.id as string, fetchImpl);
    results.push({ username: a.username as string, refreshed: refresh.ok ? refresh.data.refreshed : refresh.code, sync: sync.ok ? sync.data : { error: sync.code } });
  }
  return results;
}

// ---------- Public read model ----------

export interface PublicInstagramPost {
  id: string; username: string; permalink: string; shortcode: string | null; mediaType: IgMedia["mediaType"]; isReel: boolean; caption: string | null;
  postedAt: string; image: string; likeCount: number | null; commentsCount: number | null; metricsAt: string | null; featured: boolean;
  /** A playable file for videos, only while Instagram's signed link is still valid; otherwise the official embed plays it. */
  videoUrl: string | null;
}
export interface PublicInstagram {
  accounts: { username: string; url: string }[];
  posts: PublicInstagramPost[];
  /** Featured posts shown through Instagram's official embed (any public post, e.g. a collaboration), in the admin's order. */
  embeds: { shortcode: string; url: string }[];
}

/**
 * Pure: is a signed Instagram CDN video link still usable for at least `marginMs`?
 * Instagram puts the expiry in the `oe` parameter (hex Unix seconds). Without one,
 * we trust it for 20 hours after it was fetched.
 */
export function videoUrlUsable(url: string | null, fetchedAt: Date | null, now = new Date(), marginMs = 2 * 3600_000): boolean {
  if (!url || !isInstagramCdn(url)) return false;
  const oe = new URL(url).searchParams.get("oe");
  if (oe && /^[0-9a-fA-F]{6,12}$/.test(oe)) return parseInt(oe, 16) * 1000 > now.getTime() + marginMs;
  return Boolean(fetchedAt && now.getTime() - fetchedAt.getTime() < 20 * 3600_000);
}

/** Pure: the shortcodes saved in the featured-posts setting (valid ones only, no duplicates). */
export function featuredCodes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{5,40}$/.test(v)))].slice(0, MAX_FEATURED_EMBEDS);
}
export const MAX_FEATURED_EMBEDS = 6;

/**
 * Featured first, then the admin's priority, then real engagement (likes + comments,
 * only where Instagram reported them), then newest. Removed, hidden and image-less
 * posts never appear, and a post shared by both accounts (a collaboration) appears once.
 */
export const getPublicInstagram = unstable_cache(async (limit = 5): Promise<PublicInstagram> => {
  const sql = db();
  const [accounts, posts, setting] = await Promise.all([
    sql`select username from app.instagram_accounts where is_active order by display_order, username`,
    sql`select p.id, a.username, p.permalink, p.shortcode, p.media_type, p.product_type, p.caption, p.posted_at, p.image_path, p.like_count, p.comments_count,
               p.metrics_at, p.is_featured, p.video_url, p.video_url_at
          from app.instagram_posts p join app.instagram_accounts a on a.id = p.account_id
         where a.is_active and not p.is_hidden and p.removed_at is null and p.image_path is not null
         order by p.is_featured desc, p.priority desc,
                  (case when p.like_count is null and p.comments_count is null then null else coalesce(p.like_count, 0) + coalesce(p.comments_count, 0) end) desc nulls last,
                  p.posted_at desc
         limit ${limit * 2}`,
    sql`select value from app.site_settings where key = 'instagram.featured_shortcodes'`,
  ]);
  const seen = new Set<string>();
  const unique = posts.filter((p) => { const k = (p.shortcode as string | null) ?? (p.id as string); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
  // Featured posts we already show from the API don't need an embed as well.
  const embeds = featuredCodes(setting[0]?.value).filter((c) => !seen.has(c));
  return {
    accounts: accounts.map((a) => ({ username: a.username as string, url: `https://www.instagram.com/${a.username}/` })),
    posts: unique.map((p) => ({
      id: p.id as string, username: p.username as string, permalink: p.permalink as string, shortcode: p.shortcode as string | null,
      mediaType: p.media_type as IgMedia["mediaType"], isReel: p.product_type === "REELS",
      caption: p.caption as string | null, postedAt: new Date(p.posted_at as string).toISOString(), image: `/media/${p.image_path}`,
      likeCount: p.like_count as number | null, commentsCount: p.comments_count as number | null,
      metricsAt: p.metrics_at ? new Date(p.metrics_at as string).toISOString() : null, featured: Boolean(p.is_featured),
      videoUrl: videoUrlUsable(p.video_url as string | null, p.video_url_at ? new Date(p.video_url_at as string) : null) ? (p.video_url as string) : null,
    })),
    embeds: embeds.map((c) => ({ shortcode: c, url: `https://www.instagram.com/p/${c}/` })),
  };
}, ["public-instagram"], { tags: [INSTAGRAM_TAG], revalidate: 3600 });
