import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { env } from "./env";
import { logError } from "./log";

// Google reviews via the official Places API (New), server-side only.
//
// - The API key (GOOGLE_PLACES_API_KEY) never reaches the browser.
// - Review text is NOT stored in the database. Responses are cached in the app's
//   data cache for REVIEWS_CACHE_SECONDS, then fetched again. Confirm the
//   current Google Maps Platform caching terms before raising this.
// - Google returns at most a handful of reviews per place, so the website never
//   claims to show "all" reviews, and it links to the full list on Google Maps.

export const REVIEWS_CACHE_SECONDS = 6 * 3600;
export const GOOGLE_REVIEWS_TAG = "google-reviews";
export const MIN_RATING = 4;

export interface GoogleReview {
  name: string; rating: number; text: string; relativeTime: string; publishTime: string | null;
  author: { name: string; uri: string | null; photoUri: string | null };
  googleMapsUri: string | null;
}
export interface PlaceReviews { placeId: string; rating: number | null; userRatingCount: number | null; googleMapsUri: string | null; reviews: GoogleReview[] }
export type PlacesErrorCode = "not_configured" | "no_place_id" | "auth" | "quota" | "not_found" | "bad_response" | "network";
export type PlacesResult = { ok: true; data: PlaceReviews } | { ok: false; code: PlacesErrorCode; message: string };

const MESSAGES: Record<PlacesErrorCode, string> = {
  not_configured: "Google reviews are not configured: GOOGLE_PLACES_API_KEY is not set on the server.",
  no_place_id: "This outlet has no Google Place ID yet.",
  auth: "Google rejected the API key (check the key, its API restrictions and that Places API (New) is enabled).",
  quota: "Google's rate limit or quota was reached. The last good result is kept; try again later.",
  not_found: "Google doesn't recognise this Place ID.",
  bad_response: "Google returned an unexpected response.",
  network: "Couldn't reach Google. Try again later.",
};

const str = (v: unknown) => (typeof v === "string" ? v : null);

/** Pure: turns a Places API (New) place response into our shape. Exported for tests. */
export function parsePlace(placeId: string, json: unknown): PlaceReviews | null {
  if (!json || typeof json !== "object") return null;
  const p = json as Record<string, unknown>;
  const reviews = Array.isArray(p.reviews) ? p.reviews : [];
  return {
    placeId,
    rating: typeof p.rating === "number" ? p.rating : null,
    userRatingCount: typeof p.userRatingCount === "number" ? p.userRatingCount : null,
    googleMapsUri: str(p.googleMapsUri),
    reviews: reviews.flatMap((r): GoogleReview[] => {
      if (!r || typeof r !== "object") return [];
      const x = r as Record<string, unknown>;
      const text = (x.text as Record<string, unknown> | undefined)?.text ?? (x.originalText as Record<string, unknown> | undefined)?.text;
      const a = (x.authorAttribution ?? {}) as Record<string, unknown>;
      const name = str(x.name);
      if (!name || typeof x.rating !== "number" || typeof text !== "string" || !text.trim()) return [];
      return [{
        name, rating: x.rating, text: text.trim(), relativeTime: str(x.relativePublishTimeDescription) ?? "", publishTime: str(x.publishTime),
        author: { name: str(a.displayName) ?? "Google user", uri: str(a.uri), photoUri: str(a.photoUri) },
        googleMapsUri: str(x.googleMapsUri),
      }];
    }),
  };
}

/** One live call to Place Details (New). Never logs the key. */
export async function fetchPlaceReviews(placeId: string | null, fetchImpl: typeof fetch = fetch): Promise<PlacesResult> {
  const key = env().GOOGLE_PLACES_API_KEY;
  if (!key) return { ok: false, code: "not_configured", message: MESSAGES.not_configured };
  if (!placeId) return { ok: false, code: "no_place_id", message: MESSAGES.no_place_id };
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) return { ok: false, code: "not_found", message: MESSAGES.not_found };
  try {
    const res = await fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en&regionCode=SG`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id,rating,userRatingCount,googleMapsUri,reviews" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, code: "auth", message: MESSAGES.auth };
    if (res.status === 429) return { ok: false, code: "quota", message: MESSAGES.quota };
    if (res.status === 404 || res.status === 400) return { ok: false, code: "not_found", message: MESSAGES.not_found };
    if (!res.ok) return { ok: false, code: "bad_response", message: `${MESSAGES.bad_response} (HTTP ${res.status})` };
    const data = parsePlace(placeId, await res.json());
    return data ? { ok: true, data } : { ok: false, code: "bad_response", message: MESSAGES.bad_response };
  } catch (err) {
    logError("google_reviews.fetch", err, { placeId });
    return { ok: false, code: "network", message: MESSAGES.network };
  }
}

/** Fetches and records the attempt for the admin screen (last sync, last error). */
export async function syncOutletReviews(outletId: string, placeId: string | null): Promise<PlacesResult> {
  const r = await fetchPlaceReviews(placeId);
  const key = `google_reviews:${outletId}`;
  const detail = r.ok ? { rating: r.data.rating, userRatingCount: r.data.userRatingCount, returned: r.data.reviews.length } : { code: r.code };
  await db()`insert into app.integration_status (key, last_attempt_at, last_success_at, last_error, detail)
             values (${key}, now(), ${r.ok ? new Date() : null}, ${r.ok ? null : r.message}, ${db().json(detail as never)})
             on conflict (key) do update set last_attempt_at = now(),
               last_success_at = coalesce(excluded.last_success_at, app.integration_status.last_success_at),
               last_error = excluded.last_error, detail = excluded.detail`;
  return r;
}

/** Cached per outlet; a failed fetch is not cached as success (it throws so the previous value is kept). */
const cachedOutletReviews = (outletId: string, placeId: string) =>
  unstable_cache(async () => {
    const r = await syncOutletReviews(outletId, placeId);
    if (!r.ok) throw new Error(`google reviews: ${r.code}`);
    return r.data;
  }, ["google-reviews", outletId, placeId], { tags: [GOOGLE_REVIEWS_TAG], revalidate: REVIEWS_CACHE_SECONDS })();

export interface OutletGoogleReviews {
  outletId: string; outletName: string; rating: number | null; userRatingCount: number | null; googleMapsUri: string | null;
  reviews: (GoogleReview & { featured: boolean })[];
}

/**
 * Public read model: per outlet (never merged), reviews rated MIN_RATING or more,
 * minus those an admin hid, featured ones first. Returns null when the
 * integration isn't configured, so the page can show its fallback.
 */
export async function getPublicGoogleReviews(outlets: { id: string; name: string; googlePlaceId: string | null }[]): Promise<OutletGoogleReviews[] | null> {
  if (!env().GOOGLE_PLACES_API_KEY) return null;
  const withPlace = outlets.filter((o) => o.googlePlaceId);
  if (!withPlace.length) return null;
  const mods = await db()`select review_name, is_hidden, is_featured from app.google_review_moderation`;
  const mod = new Map(mods.map((m) => [m.review_name as string, m]));
  const results = await Promise.all(withPlace.map(async (o) => {
    try {
      const d = await cachedOutletReviews(o.id, o.googlePlaceId!);
      const reviews = d.reviews
        .filter((r) => r.rating >= MIN_RATING && !mod.get(r.name)?.is_hidden)
        .map((r) => ({ ...r, featured: Boolean(mod.get(r.name)?.is_featured) }))
        .sort((a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating || (b.publishTime ?? "").localeCompare(a.publishTime ?? ""));
      return { outletId: o.id, outletName: o.name, rating: d.rating, userRatingCount: d.userRatingCount, googleMapsUri: d.googleMapsUri, reviews };
    } catch {
      return null; // shown as "couldn't load" for this outlet; details are on the admin screen
    }
  }));
  return results.filter((r): r is OutletGoogleReviews => r !== null);
}

export interface AdminOutletReviews {
  outletId: string; outletName: string; placeId: string | null;
  status: { lastAttemptAt: Date | null; lastSuccessAt: Date | null; lastError: string | null } | null;
  data: PlaceReviews | null; error: string | null;
  moderation: Map<string, { hidden: boolean; featured: boolean }>;
}

/** Admin view: every review Google returned (all ratings), with moderation state and sync status. */
export async function getAdminGoogleReviews(): Promise<{ configured: boolean; outlets: AdminOutletReviews[] }> {
  const sql = db();
  const [outlets, status, mods] = await Promise.all([
    sql`select id, name, google_place_id from app.outlets where status = 'active' order by display_order, name`,
    sql`select key, last_attempt_at, last_success_at, last_error from app.integration_status where key like 'google_reviews:%'`,
    sql`select review_name, is_hidden, is_featured from app.google_review_moderation`,
  ]);
  const configured = Boolean(env().GOOGLE_PLACES_API_KEY);
  const st = new Map(status.map((s) => [s.key as string, s]));
  const moderation = new Map(mods.map((m) => [m.review_name as string, { hidden: m.is_hidden as boolean, featured: m.is_featured as boolean }]));
  const list = await Promise.all(outlets.map(async (o): Promise<AdminOutletReviews> => {
    const s = st.get(`google_reviews:${o.id}`);
    let data: PlaceReviews | null = null, error: string | null = null;
    if (configured && o.google_place_id) {
      try { data = await cachedOutletReviews(o.id as string, o.google_place_id as string); } catch { error = "Couldn't load reviews — see the last error."; }
    }
    return {
      outletId: o.id as string, outletName: o.name as string, placeId: o.google_place_id as string | null,
      status: s ? { lastAttemptAt: s.last_attempt_at as Date | null, lastSuccessAt: s.last_success_at as Date | null, lastError: s.last_error as string | null } : null,
      data, error, moderation,
    };
  }));
  return { configured, outlets: list };
}
