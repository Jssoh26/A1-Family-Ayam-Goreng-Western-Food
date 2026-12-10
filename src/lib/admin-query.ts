import "server-only";
import { db } from "./db";
import { isPeriodKey, resolvePeriod, type PeriodKey } from "./periods";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export type SP = Record<string, string | string[] | undefined>;
export const one = (sp: SP, k: string): string | undefined => {
  const v = sp[k];
  return typeof v === "string" ? v : undefined;
};

/** Reads ?period=&from=&to=&outlet= safely. */
export function periodFromParams(sp: SP, fallback: PeriodKey = "this_month") {
  const key = isPeriodKey(one(sp, "period")) ? (one(sp, "period") as PeriodKey) : fallback;
  const from = one(sp, "from");
  const to = one(sp, "to");
  const outlet = isUuid(one(sp, "outlet")) ? one(sp, "outlet")! : null;
  return { key, from, to, outlet, period: resolvePeriod(key, new Date(), { from, to }) };
}

export function pageFromParams(sp: SP) {
  const p = Number(one(sp, "page"));
  return Number.isInteger(p) && p > 0 && p < 10_000 ? p : 1;
}

export async function outletOptions(includeArchived = false) {
  const rows = await db()`select id, name, status from app.outlets where ${includeArchived} or status <> 'archived' order by display_order, name`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, status: r.status as string }));
}

export async function paymentOptions() {
  const rows = await db()`select id, name from app.payment_methods where is_active order by display_order`;
  return rows.map((r) => ({ value: r.id as string, label: r.name as string }));
}
