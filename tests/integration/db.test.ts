// Integration tests against a real, migrated Postgres. The app connection is
// the restricted a1_app role (as in production); the owner connection is only
// used to set up fixtures. Never run against production.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { db, type Tx } from "@/lib/db";
import { insertSale } from "@/lib/sales";
import { checkOrRedeem } from "@/lib/promotions";

const ownerUrl = process.env.MIGRATION_DATABASE_URL!;
if (!ownerUrl || /supabase\.co/.test(ownerUrl) || /supabase\.co/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Integration tests must run against a local test database");
}
const owner = postgres(ownerUrl, { max: 2, onnotice: () => {} });
const app = () => db();
let userId: string;
let outletId: string;
let itemId: string;
const tag = Math.random().toString(36).slice(2, 8);

beforeAll(async () => {
  [{ id: userId }] = await owner`insert into app.users (email, full_name, password_hash, role_id) values (${`it-${tag}@example.test`}, 'IT', 'x', 'admin') returning id`;
  [{ id: outletId }] = await owner`insert into app.outlets (slug, name, address_line, postal_code, status) values (${`it-${tag}`}, ${`IT outlet ${tag}`}, 'Test address', '000000', 'inactive') returning id`;
  const [cat] = await owner`select id from app.menu_categories limit 1`;
  [{ id: itemId }] = await owner`insert into app.menu_items (slug, name, category_id, price, current_cost) values (${`it-${tag}`}, ${`IT item ${tag}`}, ${cat.id}, 8.00, 3.00) returning id`;
});
afterAll(async () => {
  await owner.end();
  await app().end();
});

describe("database roles and RLS", () => {
  it("connects as the restricted a1_app role, not a superuser", async () => {
    const [r] = await app()`select current_user as u, (select rolsuper from pg_roles where rolname = current_user) as su, (select rolbypassrls from pg_roles where rolname = current_user) as bypass`;
    expect(r.u).toBe("a1_app");
    expect(r.su).toBe(false);
    expect(r.bypass).toBe(false);
  });
  it("every table in the app schema has row-level security enabled", async () => {
    const rows = await owner`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' and not c.relrowsecurity`;
    expect(rows.map((r) => r.relname)).toEqual([]);
  });
  it("PUBLIC (and therefore Supabase anon/authenticated) has no privileges on app tables", async () => {
    const rows = await owner`select table_name, privilege_type from information_schema.role_table_grants where table_schema = 'app' and grantee in ('PUBLIC','anon','authenticated')`;
    expect(rows).toEqual([]);
  });
});

describe("audit log is append-only", () => {
  it("a1_app can insert but not update or delete", async () => {
    const [row] = await app()`insert into app.audit_logs (actor_label, action, outcome) values ('it', ${`it.${tag}`}, 'success') returning id`;
    await expect(app()`update app.audit_logs set action = 'tampered' where id = ${row.id}`).rejects.toThrow();
    await expect(app()`delete from app.audit_logs where id = ${row.id}`).rejects.toThrow();
    const [after] = await app()`select action from app.audit_logs where id = ${row.id}`;
    expect(after.action).toBe(`it.${tag}`);
  });
  it("even the owner role is blocked by the immutability trigger", async () => {
    const [row] = await owner`insert into app.audit_logs (actor_label, action, outcome) values ('it', 'it.owner', 'success') returning id`;
    await expect(owner`update app.audit_logs set action = 'x' where id = ${row.id}`).rejects.toThrow(/append-only/);
  });
});

describe("sales: snapshots and immutable financial fields", () => {
  let saleId: string;
  it("records a sale with the price and cost as they were at the time", async () => {
    const r = await app().begin((tx) => insertSale(tx as unknown as Tx, {
      outletId, occurredAt: new Date(Date.now() - 60_000), paymentMethodId: null, referenceNo: null, notes: null, discount: 0, tax: 0,
      lines: [{ menuItemId: itemId, name: "IT item", quantity: "3", unitPrice: 800, unitCost: null }],
    }, { userId }));
    saleId = (r as { id: string }).id;
    const [line] = await app()`select unit_price::text, unit_cost::text, line_total::text, line_cost::text, cost_source from app.sales_transaction_items where transaction_id = ${saleId}`;
    expect(line).toMatchObject({ unit_price: "8.00", unit_cost: "3.00", line_total: "24.00", line_cost: "9.00", cost_source: "menu_history" });
  });
  it("changing the menu price and cost later does not alter the recorded sale", async () => {
    await app()`update app.menu_items set price = 9.50, current_cost = 4.20 where id = ${itemId}`;
    const [line] = await app()`select unit_price::text, unit_cost::text from app.sales_transaction_items where transaction_id = ${saleId}`;
    expect(line).toEqual({ unit_price: "8.00", unit_cost: "3.00" });
    const [t] = await app()`select total_amount::text from app.sales_transactions where id = ${saleId}`;
    expect(t.total_amount).toBe("24.00");
  });
  it("financial fields of a recorded sale cannot be edited (corrections must void + re-record)", async () => {
    await expect(app()`update app.sales_transactions set subtotal = 1, total_amount = 1 where id = ${saleId}`).rejects.toThrow();
    await expect(app()`update app.sales_transaction_items set unit_price = 1 where transaction_id = ${saleId}`).rejects.toThrow();
  });
  it("sales cannot be deleted by the app role", async () => {
    await expect(app()`delete from app.sales_transactions where id = ${saleId}`).rejects.toThrow();
  });
  it("database constraints reject inconsistent totals even if the app had a bug", async () => {
    await expect(owner`insert into app.sales_transactions (outlet_id, occurred_at, subtotal, discount_total, total_amount, source)
                       values (${outletId}, now(), 10.00, 0, 12.00, 'manual')`).rejects.toThrow(/total_consistent|check constraint/);
  });
});

describe("promotion redemption is atomic", () => {
  it("with a limit of 1, ten concurrent confirmations produce exactly one redemption", async () => {
    const code = `IT${tag.toUpperCase()}`.replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const [p] = await owner`insert into app.promotions (name, code, promotion_type, discount_type, discount_value, starts_at, ends_at, status, total_redemption_limit)
                             values ('IT promo', ${code}, 'percentage', 'percentage', 10, now() - interval '1 day', now() + interval '1 day', 'active', 1) returning id`;
    const attempts = await Promise.allSettled(Array.from({ length: 10 }, () =>
      app().begin((tx) => checkOrRedeem(tx as unknown as Tx, { code, outletId, orderAmount: 2000, eligibleAmount: null, phone: null, transactionId: null }, true, userId)),
    ));
    const confirmed = attempts.filter((a) => a.status === "fulfilled" && (a.value as { ref: string | null }).ref);
    expect(confirmed).toHaveLength(1);
    const [{ n }] = await owner`select count(*)::int as n from app.promotion_redemptions where promotion_id = ${p.id}`;
    expect(n).toBe(1);
  });
  it("phone numbers are stored only as a keyed hash", async () => {
    const code = `IP${tag.toUpperCase()}`.replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const [p] = await owner`insert into app.promotions (name, code, promotion_type, discount_type, discount_value, starts_at, ends_at, status, per_customer_limit)
                             values ('IT promo 2', ${code}, 'percentage', 'percentage', 10, now() - interval '1 day', now() + interval '1 day', 'active', 1) returning id`;
    const run = () => app().begin((tx) => checkOrRedeem(tx as unknown as Tx, { code, outletId, orderAmount: 2000, eligibleAmount: null, phone: "9123 4567", transactionId: null }, true, userId));
    expect((await run()).ref).toBeTruthy();
    const second = await run();
    expect(second.ref).toBeNull();
    expect(second.evaluation.reasons.join(" ")).toMatch(/maximum/);
    const [r] = await owner`select customer_ref_hash from app.promotion_redemptions where promotion_id = ${p.id}`;
    expect(r.customer_ref_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.customer_ref_hash).not.toContain("91234567");
  });
});
