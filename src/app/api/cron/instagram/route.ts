import { revalidateTag } from "next/cache";
import { safeEqual } from "@/lib/crypto";
import { INSTAGRAM_TAG, runInstagramSync } from "@/lib/instagram";
import { logError, logInfo } from "@/lib/log";

// Daily Instagram sync (Vercel Cron). Protected by CRON_SECRET.
// Refreshes long-lived tokens that are due, then fetches recent posts.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  try {
    const results = await runInstagramSync();
    revalidateTag(INSTAGRAM_TAG, { expire: 0 });
    logInfo("instagram.cron", { accounts: results.length });
    return Response.json({ ok: true, results });
  } catch (err) {
    logError("instagram.cron_failed", err);
    return Response.json({ ok: false }, { status: 500 });
  }
}
