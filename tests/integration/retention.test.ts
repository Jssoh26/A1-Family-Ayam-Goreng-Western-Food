// The daily clean-up against a real, migrated Postgres, as the restricted a1_app role: it must do what the Privacy Policy says.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { db } from "@/lib/db";
import { enforceRetention, KEEP } from "@/lib/retention";

const ownerUrl = process.env.MIGRATION_DATABASE_URL!;
if (!ownerUrl || /supabase\.co/.test(ownerUrl) || /supabase\.co/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Integration tests must run against a local test database");
}
const owner = postgres(ownerUrl, { max: 2, onnotice: () => {} });
const tag = Math.random().toString(36).slice(2, 8);
let userId: string, outletId: string;

beforeAll(async () => {
  [{ id: userId }] = await owner`insert into app.users (email, full_name, password_hash, role_id) values (${`keep-${tag}@example.test`}, 'Keep', 'x', 'admin') returning id`;
  [{ id: outletId }] = await owner`insert into app.outlets (slug, name, address_line, postal_code, status) values (${`keep-${tag}`}, ${`Keep ${tag}`}, 'Test address', '000000', 'inactive') returning id`;
});
afterAll(async () => {
  await owner`delete from app.customer_enquiries where name like ${`${tag}%`}`;
  await owner`delete from app.promotion_redemptions where outlet_id = ${outletId}`;
  await owner`delete from app.promotions where name like ${`${tag}%`}`;
  await owner`delete from app.outlets where id = ${outletId}`;
  await owner`delete from app.users where id = ${userId}`;
  await owner.end();
  await db().end();
});

/** An enquiry that arrived, and was perhaps last touched by staff, so many days ago. */
const enquiry = (name: string, status: string, arrived: number, handled: number | null) => owner`
  insert into app.customer_enquiries (name, email, topic, message, status, consent_at, created_at, handled_at, handled_by)
  values (${`${tag} ${name}`}, 'visitor@example.test', 'general', 'A test message', ${status}, now() - make_interval(days => ${arrived}), now() - make_interval(days => ${arrived}),
          ${handled === null ? null : owner`now() - make_interval(days => ${handled})`}, ${handled === null ? null : userId})`;

describe("enquiries", () => {
  it("go two years after they were last handled, or after they arrived if nobody has, whatever their status", async () => {
    const YEARS = 365 * KEEP.enquiryYears;
    await enquiry("gone: closed long ago", "closed", 1200, YEARS + 5);
    await enquiry("gone: never opened", "new", YEARS + 5, null);
    await enquiry("gone: left in progress", "in_progress", 1000, YEARS + 5);
    await enquiry("gone: spam", "spam", YEARS + 40, YEARS + 5);
    await enquiry("kept: old, but answered last month", "closed", 1200, 30);
    await enquiry("kept: old, and still being worked on", "in_progress", 1200, 200);
    await enquiry("kept: not yet two years", "new", YEARS - 5, null);
    const { failed } = await enforceRetention(db());
    expect(failed).toEqual([]);
    const left = await owner`select name from app.customer_enquiries where name like ${`${tag}%`} order by name`;
    expect(left.map((r) => (r.name as string).slice(tag.length + 1))).toEqual(["kept: not yet two years", "kept: old, and still being worked on", "kept: old, but answered last month"]);
  });
});

describe("phone numbers on vouchers", () => {
  const promotion = async (name: string, endedDaysAgo: number) => {
    const [p] = await owner`
      insert into app.promotions (name, code, promotion_type, discount_type, discount_value, starts_at, ends_at, status, per_customer_limit)
      values (${`${tag} ${name}`}, ${`${tag}${name}`.toUpperCase()}, 'percentage', 'percentage', 10, now() - interval '900 days', now() - make_interval(days => ${endedDaysAgo}), 'ended', 2) returning id`;
    // Two customers, one of them twice, and one without a phone.
    for (const phone of ["a".repeat(64), "a".repeat(64), "b".repeat(64), null]) {
      await owner`insert into app.promotion_redemptions (promotion_id, outlet_id, customer_ref_hash, order_amount, discount_amount, redeemed_by) values (${p.id}, ${outletId}, ${phone}, 20.00, 2.00, ${userId})`;
    }
    return p.id as string;
  };
  const rows = (id: string) => owner`select customer_ref_hash as phone, order_amount::text as amount, discount_amount::text as discount, status from app.promotion_redemptions where promotion_id = ${id} order by redemption_ref`;

  it("lose their link to the phone a year after the promotion ended, and only then; the figures stay", async () => {
    const [over, recent] = [await promotion("OVER", 400), await promotion("RECENT", 300)];
    const { done, failed } = await enforceRetention(db());
    expect(failed).toEqual([]);
    expect(done.voucherPhonesCleared).toBeGreaterThanOrEqual(3);

    const old = await rows(over);
    expect(old.map((r) => [r.amount, r.discount, r.status])).toEqual(Array(4).fill(["20.00", "2.00", "confirmed"]));
    expect(old[3].phone).toBeNull();
    for (const r of old.slice(0, 3)) expect(r.phone).toMatch(/^removed:[0-9a-f-]{36}$/);
    expect(old[0].phone).toBe(old[1].phone); // the same customer keeps one label, so "different customers" is still 2
    expect(old[0].phone).not.toBe(old[2].phone);

    expect((await rows(recent)).map((r) => r.phone)).toEqual(["a".repeat(64), "a".repeat(64), "b".repeat(64), null]);

    await enforceRetention(db()); // the next night changes nothing more
    expect((await rows(over)).map((r) => r.phone)).toEqual(old.map((r) => r.phone));
  });
});

describe("the rest", () => {
  it("old scrambled internet addresses go, today's stay; one rule that fails does not stop the others", async () => {
    await owner`insert into app.rate_limits (key, window_start, count) values (${`keep-old-${tag}`}, now() - interval '3 days', 1), (${`keep-new-${tag}`}, now(), 1)`;
    // A database that refuses the first statement it is given, and passes the others on.
    let calls = 0;
    const real = db();
    const flaky = ((...args: Parameters<typeof real>) => { if (++calls === 2) throw new Error("no"); return real(...args); }) as unknown as typeof real;
    const { done, failed } = await enforceRetention(flaky);
    expect(failed).toHaveLength(1);
    expect(Object.keys(done).length).toBeGreaterThanOrEqual(5);
    const left = await owner`select key from app.rate_limits where key like ${`keep-%-${tag}`}`;
    expect(left.map((r) => r.key)).toEqual([`keep-new-${tag}`]);
    await owner`delete from app.rate_limits where key like ${`keep-%-${tag}`}`;
  });
});
