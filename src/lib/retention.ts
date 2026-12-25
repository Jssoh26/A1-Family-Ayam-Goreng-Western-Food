import "server-only";
import type { Sql } from "./db";
import { logError } from "./log";

/**
 * How long personal data is kept, and the clean-up that keeps that promise. The Privacy Policy prints these same numbers
 * (app/[lang]/privacy/page.tsx), so what the site says and what it does cannot drift apart.
 */
export const KEEP = {
  /** Enquiries: counted from the last time staff updated them, or from their arrival if nobody has. Every status, open ones too. */
  enquiryYears: 2,
  /** Anonymous statistics, and the scrambled visit number on dish-open counts (the counts themselves stay). */
  statisticsMonths: 25,
  /** The scrambled phone number on a voucher redemption: counted from the end of the promotion. */
  voucherMonths: 12,
  /** Scrambled internet addresses that limit how often someone may send something. */
  requestDays: 2,
  /** Staff sign-in sessions and one-time links, after they have expired. */
  staffSessionDays: 30,
} as const;

const RULES: Record<string, (sql: Sql) => Promise<{ count: number }>> = {
  rateLimits: (sql) => sql`delete from app.rate_limits where window_start < now() - make_interval(days => ${KEEP.requestDays})`,
  analytics: (sql) => sql`delete from app.analytics_events where created_at < now() - make_interval(months => ${KEEP.statisticsMonths})`,
  dishOpenIdsCleared: (sql) => sql`
    update app.menu_item_opens set visitor_hash = null
     where visitor_hash is not null and opened_at < now() - make_interval(months => ${KEEP.statisticsMonths})`,
  enquiries: (sql) => sql`delete from app.customer_enquiries where coalesce(handled_at, created_at) < now() - make_interval(years => ${KEEP.enquiryYears})`,
  // The phone's scrambled form is swapped for a random label, one per customer and promotion. Nobody can trace the label back to a
  // phone, amounts are untouched, and "how many different customers used this" stays right. (MATERIALIZED: one label per customer.)
  voucherPhonesCleared: (sql) => sql`
    with old as materialized (
      select d.promotion_id, d.customer_ref_hash, 'removed:' || gen_random_uuid() as label
        from (select distinct r.promotion_id, r.customer_ref_hash
                from app.promotion_redemptions r join app.promotions p on p.id = r.promotion_id
               where r.customer_ref_hash is not null and r.customer_ref_hash not like 'removed:%'
                 and p.ends_at < now() - make_interval(months => ${KEEP.voucherMonths})) d)
    update app.promotion_redemptions r set customer_ref_hash = old.label
      from old where r.promotion_id = old.promotion_id and r.customer_ref_hash = old.customer_ref_hash`,
  sessions: (sql) => sql`delete from app.user_sessions where expires_at < now() - make_interval(days => ${KEEP.staffSessionDays})`,
  tokens: (sql) => sql`delete from app.auth_tokens where expires_at < now() - make_interval(days => ${KEEP.staffSessionDays})`,
};

/** Runs every rule, once a day (/api/cron/maintenance). One rule that fails is reported and does not stop the others. */
export async function enforceRetention(sql: Sql): Promise<{ done: Record<string, number>; failed: string[] }> {
  const done: Record<string, number> = {};
  const failed: string[] = [];
  for (const [name, rule] of Object.entries(RULES)) {
    try {
      done[name] = (await rule(sql)).count;
    } catch (err) {
      failed.push(name);
      logError("maintenance.rule_failed", err, { rule: name });
    }
  }
  return { done, failed };
}
