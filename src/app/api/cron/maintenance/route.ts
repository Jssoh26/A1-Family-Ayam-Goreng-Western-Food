import { db } from "@/lib/db";
import { safeEqual } from "@/lib/crypto";
import { logError, logInfo } from "@/lib/log";
import { enforceRetention } from "@/lib/retention";

// Scheduled housekeeping (e.g. Vercel Cron, daily). Protected by CRON_SECRET.
// Deletes personal data that is past its time (src/lib/retention.ts, the same periods as in the Privacy Policy) and closes promotions
// that are over. Answers 500 if any part failed, so that the scheduler shows it; the other parts have still run.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  try {
    const sql = db();
    const { done, failed } = await enforceRetention(sql);
    const ended = await sql`update app.promotions set status = 'ended' where status in ('active','paused') and ends_at < now()`;
    const summary = { ...done, promotionsEnded: ended.count, ...(failed.length ? { failed } : {}) };
    logInfo("maintenance.done", summary);
    return Response.json({ ok: failed.length === 0, ...summary }, { status: failed.length ? 500 : 200 });
  } catch (err) {
    logError("maintenance.failed", err);
    return Response.json({ ok: false }, { status: 500 });
  }
}
