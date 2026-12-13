import { db } from "@/lib/db";
import { safeEqual } from "@/lib/crypto";
import { logError, logInfo } from "@/lib/log";

// Scheduled housekeeping (e.g. Vercel Cron, daily). Protected by CRON_SECRET.
// Enforces the retention periods published in the Privacy Policy.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  try {
    const sql = db();
    const r1 = await sql`delete from app.rate_limits where window_start < now() - interval '2 days'`;
    const r2 = await sql`delete from app.analytics_events where created_at < now() - interval '25 months'`;
    const r3 = await sql`delete from app.customer_enquiries where created_at < now() - interval '2 years' and status in ('closed','spam')`;
    const r4 = await sql`delete from app.user_sessions where expires_at < now() - interval '30 days'`;
    const r5 = await sql`delete from app.auth_tokens where expires_at < now() - interval '30 days'`;
    const r6 = await sql`update app.promotions set status = 'ended' where status in ('active','paused') and ends_at < now()`;
    // Dish-open counts are kept, but the (hashed) visit identifiers are cleared after 25 months.
    // Tolerates the table not existing yet (before the Dec 2026 popularity update is applied).
    const r7 = await sql`update app.menu_item_opens set visitor_hash = null where visitor_hash is not null and opened_at < now() - interval '25 months'`
      .catch((err) => { logError("maintenance.dish_opens_failed", err); return { count: 0 }; });
    const summary = { rateLimits: r1.count, analytics: r2.count, enquiries: r3.count, sessions: r4.count, tokens: r5.count, promotionsEnded: r6.count, dishOpenIdsCleared: r7.count };
    logInfo("maintenance.done", summary);
    return Response.json({ ok: true, ...summary });
  } catch (err) {
    logError("maintenance.failed", err);
    return Response.json({ ok: false }, { status: 500 });
  }
}
