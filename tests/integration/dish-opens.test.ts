// Dish-open recording against a real, migrated Postgres (restricted a1_app role).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { db } from "@/lib/db";
import { recordDishOpen } from "@/lib/dish-opens";
import { dishStats, publicRankings, resolvePopPeriod } from "@/lib/popularity";

const ownerUrl = process.env.MIGRATION_DATABASE_URL!;
if (!ownerUrl || /supabase\.co/.test(ownerUrl) || /supabase\.co/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Integration tests must run against a local test database");
}
const owner = postgres(ownerUrl, { max: 2, onnotice: () => {} });
const tag = Math.random().toString(36).slice(2, 8);
let pub: string; let draft: string; let catId: string;
const net = `net-${tag}`;
const open = (menuItemId: string, visitorId: string, eventKey = crypto.randomUUID()) =>
  recordDishOpen({ eventKey, menuItemId, visitorId, device: "mobile", networkKey: net });

beforeAll(async () => {
  [{ id: catId }] = await owner`select id from app.menu_categories where slug = 'sides'`;
  [{ id: pub }] = await owner`insert into app.menu_items (slug, name, category_id, status) values (${`po-${tag}`}, ${`Pop test ${tag}`}, ${catId}, 'published') returning id`;
  [{ id: draft }] = await owner`insert into app.menu_items (slug, name, category_id, status) values (${`pd-${tag}`}, ${`Pop draft ${tag}`}, ${catId}, 'draft') returning id`;
});
afterAll(async () => {
  await owner`delete from app.menu_item_opens where item_slug like ${`p_-${tag}`}`.catch(() => {});
  await owner`delete from app.menu_items where slug = ${`pd-${tag}`}`.catch(() => {}); // the draft fixture (the published one is deleted by the last test)
  await owner`delete from app.rate_limits where key like 'opens:%'`.catch(() => {});
  await owner.end();
  await db().end();
});

describe("dish open recording", () => {
  it("records a qualifying open, with the dish's name and kind captured, and no raw visit id", async () => {
    expect(await open(pub, `visit-a-${tag}-0000`)).toBe("recorded");
    const [r] = await owner`select * from app.menu_item_opens where menu_item_id = ${pub}`;
    expect(r.item_slug).toBe(`po-${tag}`);
    expect(r.course).toBe("side");
    expect(r.category_name).toBeTruthy();
    expect(JSON.stringify(r)).not.toContain(`visit-a-${tag}`);
  });
  it("ignores the same visit re-opening the same dish, and a re-sent event", async () => {
    const key = crypto.randomUUID();
    expect(await open(pub, `visit-b-${tag}-0000`, key)).toBe("recorded");
    expect(await open(pub, `visit-b-${tag}-0000`)).toBe("duplicate");
    expect(await open(pub, `visit-c-${tag}-0000`, key)).toBe("duplicate"); // same event key retried
    const [{ n }] = await owner`select count(*)::int as n from app.menu_item_opens where menu_item_id = ${pub}`;
    expect(n).toBe(2); // visit a + visit b
  });
  it("counts concurrent opens by one visit once", async () => {
    const v = `visit-d-${tag}-0000`;
    const res = await Promise.all(Array.from({ length: 6 }, () => open(pub, v)));
    expect(res.filter((x) => x === "recorded")).toHaveLength(1);
  });
  it("counts different visits separately; stats separate opens from distinct visits", async () => {
    const [s] = (await dishStats(db(), null, resolvePopPeriod("all").end)).filter((d) => d.id === pub);
    expect(s.opens).toBe(3); // visits a, b, d
    expect(s.visits).toBe(3);
    expect(s.course).toBe("side");
    expect(s.lastOpened).toBeInstanceOf(Date);
  });
  it("does not count drafts, unknown dishes, or visits without a usable id", async () => {
    expect(await open(draft, `visit-e-${tag}-0000`)).toBe("not_eligible");
    expect(await open(crypto.randomUUID(), `visit-e-${tag}-0000`)).toBe("not_eligible");
    expect(await open(pub, "anonymous0")).toBe("not_eligible");
  });
  it("the app cannot edit or delete recorded opens, only clear the visit hash", async () => {
    const sql = db();
    await expect(sql`update app.menu_item_opens set item_name = 'x' where menu_item_id = ${pub}`).rejects.toThrow(/permission denied/);
    await expect(sql`delete from app.menu_item_opens where menu_item_id = ${pub}`).rejects.toThrow(/permission denied/);
    await expect(sql`update app.menu_item_opens set visitor_hash = null where menu_item_id = ${pub}`).resolves.toBeDefined();
  });
  it("a dish below the public minimum is not ranked, even though its opens are recorded", async () => {
    const stats = await dishStats(db(), null, resolvePopPeriod("all").end);
    // Opens exist for pub but visitor_hash was cleared above, so distinct visits are 0: not publicly rankable.
    expect(publicRankings(stats.filter((d) => d.id === pub)).categoryRanks).toEqual({});
  });
  it("opens keep their history when the dish is deleted (link cleared, name kept)", async () => {
    await owner`delete from app.menu_items where id = ${pub}`;
    const rows = await owner`select menu_item_id, item_name from app.menu_item_opens where item_slug = ${`po-${tag}`}`;
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.every((r) => r.menu_item_id === null && r.item_name === `Pop test ${tag}`)).toBe(true);
  });
});
