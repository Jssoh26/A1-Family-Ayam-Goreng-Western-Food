import "server-only";
import { db } from "./db";
import { logError } from "./log";

/**
 * Fixed-window limiter backed by Postgres so it holds across serverless
 * instances. Returns true when the request is allowed.
 * Fails CLOSED for authentication (failOpen=false) and open for low-risk
 * public endpoints such as analytics.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, failOpen = false): Promise<boolean> {
  try {
    const [row] = await db()`select app.rate_limit_hit(${key}, ${windowSeconds}, ${limit}) as ok`;
    return Boolean(row?.ok);
  } catch (err) {
    logError("rate_limit.failed", err, { key: key.split(":")[0] });
    return failOpen;
  }
}
