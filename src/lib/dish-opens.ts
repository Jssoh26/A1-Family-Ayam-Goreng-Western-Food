import "server-only";
import { hmacHex } from "./crypto";
import { db } from "./db";
import { logError } from "./log";
import { rateLimit } from "./rate-limit";

// "Dish opens": the interaction that dish popularity is built on.
//
// What counts: a visitor who accepted analytics opened a published dish's
// page (from a menu card, a homepage card, a search result or a shared link).
// The browser sends one event per page view; only this server decides whether
// it counts, and it records a single row. The browser never sends a count.
//
// What does not count (checked here, server-side):
// - the same visit opening the same dish again within OPEN_DEDUPE_MINUTES
//   (reloads, back/forward, double taps, re-renders);
// - a repeated delivery of the same event (same event key);
// - signed-in staff and admins (checked by the caller with the real session);
// - bots and scripted clients (user agent), cross-site posts, prefetches;
// - more than the per-visit / per-network hourly limits;
// - drafts, archived dishes and unknown ids;
// - visits without a usable visit id (nothing to de-duplicate on).

export const OPEN_DEDUPE_MINUTES = 30;
export const OPENS_PER_VISIT_PER_HOUR = 40;
export const OPENS_PER_NETWORK_PER_HOUR = 120;

const BOT_UA = /bot|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegram|discord|embedly|python|curl|wget|httpclient|http-client|node-fetch|undici|axios|go-http|java\/|okhttp|postman|insomnia|phantom|selenium|puppeteer|playwright|cypress/i;

/** True for user agents that are not a person's browser (or no user agent at all). */
export function isAutomatedUserAgent(ua: string | null | undefined): boolean {
  return !ua || ua.length < 20 || BOT_UA.test(ua);
}

/** True when the request is a speculative prefetch/prerender rather than a real view. */
export function isPrefetch(h: Headers): boolean {
  const p = `${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""} ${h.get("x-purpose") ?? ""}`.toLowerCase();
  return p.includes("prefetch") || p.includes("prerender") || p.includes("preview");
}

/** Keyed hash of the random per-tab visit id (the id itself is not stored). */
export const visitorHash = (visitorId: string) => hmacHex(`dish-open:${visitorId}`).slice(0, 32);

export type OpenOutcome = "recorded" | "duplicate" | "rate_limited" | "not_eligible" | "error";

export async function recordDishOpen(input: {
  eventKey: string;
  menuItemId: string;
  visitorId: string;
  device: "mobile" | "tablet" | "desktop" | null;
  networkKey: string; // hashed IP, for the per-network limit
}): Promise<OpenOutcome> {
  if (input.visitorId === "anonymous0") return "not_eligible"; // browser storage blocked: can't de-duplicate
  const vh = visitorHash(input.visitorId);
  try {
    if (!(await rateLimit(`opens:net:${input.networkKey}`, OPENS_PER_NETWORK_PER_HOUR, 3600))) return "rate_limited";
    if (!(await rateLimit(`opens:visit:${vh}`, OPENS_PER_VISIT_PER_HOUR, 3600))) return "rate_limited";
    return await db().begin(async (tx) => {
      // Serialise concurrent opens of the same dish by the same visit so the
      // de-duplication check can't be raced.
      await tx`select pg_advisory_xact_lock(hashtext(${`${vh}:${input.menuItemId}`}))`;
      const rows = await tx`
        insert into app.menu_item_opens (event_key, menu_item_id, item_slug, item_name, category_id, category_name, course, visitor_hash, device)
        select ${input.eventKey}::uuid, m.id, m.slug, m.name, c.id, c.name, c.course, ${vh}, ${input.device}
          from app.menu_items m join app.menu_categories c on c.id = m.category_id
         where m.id = ${input.menuItemId}::uuid and m.status = 'published'
           and not exists (
             select 1 from app.menu_item_opens o
              where o.visitor_hash = ${vh} and o.menu_item_id = m.id
                and o.opened_at > now() - make_interval(mins => ${OPEN_DEDUPE_MINUTES}))
        on conflict (event_key) do nothing
        returning id`;
      if (rows.length) return "recorded" as const;
      const [known] = await tx`select 1 from app.menu_items where id = ${input.menuItemId}::uuid and status = 'published'`;
      return known ? ("duplicate" as const) : ("not_eligible" as const);
    });
  } catch (err) {
    logError("dish_open.record_failed", err);
    return "error";
  }
}
