import { z } from "zod";
import { db } from "@/lib/db";
import { hmacHex } from "@/lib/crypto";
import { logError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { getSession, sessionCookieName } from "@/lib/auth/session";
import { isAutomatedUserAgent, isPrefetch, recordDishOpen } from "@/lib/dish-opens";
import { isSameOrigin, metaFromHeaders } from "@/lib/request";
import { getSetting } from "@/lib/settings";

// Anonymous engagement events (sent only after visitor consent).
// Failures here never affect the website: we always answer 204.
// Events from bots, scripted clients and signed-in staff are dropped. An
// "item_view" with an event key is also offered to recordDishOpen(), which
// decides whether it counts towards dish popularity (src/lib/dish-opens.ts).
const Event = z.object({
  type: z.enum([
    "page_view", "menu_impression", "item_view", "item_click", "category_select", "menu_search", "featured_click",
    "promotion_view", "promotion_click", "promotion_code_copy", "outlet_select", "directions_click", "call_click",
    "contact_click", "social_click", "enquiry_submit", "experiment_impression", "experiment_click", "order_click",
  ]),
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/).optional(),
  path: z.string().max(200).regex(/^\//).optional(),
  menuItemId: z.uuid().optional(),
  categoryId: z.uuid().optional(),
  outletId: z.uuid().optional(),
  promotionId: z.uuid().optional(),
  experimentId: z.uuid().optional(),
  variant: z.string().max(40).optional(),
  searchTerm: z.string().max(80).optional(),
  referrer: z.string().max(120).nullable().optional(),
  device: z.enum(["mobile", "tablet", "desktop"]).optional(),
  eventKey: z.uuid().optional(),
});

const noContent = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  try {
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > 4096) return noContent();
    const { ip, userAgent } = metaFromHeaders(req.headers);
    if (isAutomatedUserAgent(userAgent) || isPrefetch(req.headers)) return noContent();
    const network = ip ? hmacHex(ip).slice(0, 32) : "unknown";
    if (!(await rateLimit(`events:${network}`, 120, 60, true))) return noContent();
    if ((await getSetting<boolean>("analytics.enabled")) === false) return noContent();
    const parsed = Event.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return noContent();
    const e = parsed.data;
    // Staff and admins browsing the public site (e.g. checking a dish) are not customers.
    if (req.headers.get("cookie")?.includes(`${sessionCookieName()}=`) && (await getSession())) return noContent();
    const term = e.searchTerm?.toLowerCase().replace(/[^\p{L}\p{N} &'-]/gu, "").trim().slice(0, 80) || null;
    // Unknown foreign keys are dropped rather than failing the insert.
    await db()`
      insert into app.analytics_events (event_type, visitor_id, path, menu_item_id, category_id, outlet_id, promotion_id,
                                        experiment_id, variant, search_term, referrer_host, device)
      select ${e.type}, ${e.visitorId ?? null}, ${e.path ?? null},
             (select id from app.menu_items where id = ${e.menuItemId ?? null}::uuid),
             (select id from app.menu_categories where id = ${e.categoryId ?? null}::uuid),
             (select id from app.outlets where id = ${e.outletId ?? null}::uuid),
             (select id from app.promotions where id = ${e.promotionId ?? null}::uuid),
             (select id from app.experiments where id = ${e.experimentId ?? null}::uuid),
             ${e.variant ?? null}, ${term}, ${e.referrer?.replace(/[^a-z0-9.-]/gi, "").slice(0, 120) || null}, ${e.device ?? null}`;
    if (e.type === "item_view" && e.eventKey && e.menuItemId && e.visitorId && isSameOrigin(req)) {
      await recordDishOpen({ eventKey: e.eventKey, menuItemId: e.menuItemId, visitorId: e.visitorId, device: e.device ?? null, networkKey: network });
    }
  } catch (err) {
    logError("analytics.ingest_failed", err);
  }
  return noContent();
}
