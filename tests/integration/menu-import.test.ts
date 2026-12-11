// Menu import against the local test database, with the AI reading stubbed.
// Checks the diff, that only approved lines change the menu, that outlet prices
// keep history, and that recorded sales keep the price they were sold at.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { db } from "@/lib/db";
import { deleteObject } from "@/lib/storage";

const tag = Math.random().toString(36).slice(2, 8);
const N = (s: string) => `IT ${s} ${tag}`;

vi.mock("@/lib/ai/menu", () => ({
  extractMenu: vi.fn(async () => ({
    status: "succeeded", model: "stub", inputTokens: 1, outputTokens: 1,
    result: {
      overall_confidence: 0.9, issues: [],
      items: [
        { name: N("Chop"), category: null, price: "7.50", description: null, confidence: 0.95 },     // unchanged
        { name: N("Fish"), category: null, price: "9.00", description: null, confidence: 0.95 },     // updated (8.00 → 9.00)
        { name: N("Pasta"), category: null, price: "6.00", description: "Tomato", confidence: 0.6 }, // new
      ],
    },
  })),
}));

const ownerUrl = process.env.MIGRATION_DATABASE_URL!;
if (!ownerUrl || /supabase\.co/.test(ownerUrl) || /supabase\.co/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Integration tests must run against a local test database");
}
const owner = postgres(ownerUrl, { max: 2, onnotice: () => {} });
let actor: { id: string; email: string };
let outletA: string, outletB: string, catId: string;
const items: Record<string, string> = {};
let importId: string;
let storagePath: string;

beforeAll(async () => {
  const [u] = await owner`insert into app.users (email, full_name, password_hash, role_id) values (${`it-${tag}@example.test`}, 'IT', 'x', 'admin') returning id, email`;
  actor = { id: u.id as string, email: u.email as string };
  [{ id: outletA }] = await owner`insert into app.outlets (slug, name, address_line, postal_code, status) values (${`it-a-${tag}`}, ${`IT A ${tag}`}, 'Test', '000000', 'inactive') returning id`;
  [{ id: outletB }] = await owner`insert into app.outlets (slug, name, address_line, postal_code, status) values (${`it-b-${tag}`}, ${`IT B ${tag}`}, 'Test', '000000', 'inactive') returning id`;
  [{ id: catId }] = await owner`select id from app.menu_categories limit 1`;
  for (const [k, price] of [["Chop", "7.50"], ["Fish", "8.00"], ["Gone", "5.00"]] as const) {
    const [r] = await owner`insert into app.menu_items (slug, name, category_id, price, status) values (${`it-${k.toLowerCase()}-${tag}`}, ${N(k)}, ${catId}, ${price}, 'published') returning id`;
    items[k] = r.id as string;
  }
});
afterAll(async () => {
  // Leave no test dishes visible on the local website.
  await owner`update app.menu_items set status = 'archived' where name like ${`IT % ${tag}`}`;
  if (storagePath) await deleteObject(storagePath);
  await owner.end();
  await db().end();
});

describe("menu import", () => {
  it("reads a screenshot into review lines without changing the menu", async () => {
    const { createMenuImport, runMenuImport } = await import("@/lib/menu-imports");
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(tag)]);
    importId = await createMenuImport(new File([png], "google-menu.png", { type: "image/png" }), outletA, actor);
    const r = await runMenuImport(importId, actor);
    expect(r.ok).toBe(true);
    const [imp] = await owner`select status, storage_path from app.menu_imports where id = ${importId}`;
    storagePath = imp.storage_path as string;
    expect(imp.status).toBe("needs_review");
    const lines = await owner`select kind, menu_item_id, extracted_name, current_price::text from app.menu_import_lines where import_id = ${importId}`;
    const find = (id: string) => lines.find((l) => l.menu_item_id === id);
    expect(find(items.Chop)?.kind).toBe("unchanged");
    expect(find(items.Fish)).toMatchObject({ kind: "updated", current_price: "8.00" });
    expect(find(items.Gone)?.kind).toBe("removed");
    expect(lines.find((l) => l.extracted_name === N("Pasta"))?.kind).toBe("new");
    const [fish] = await owner`select price::text from app.menu_items where id = ${items.Fish}`;
    expect(fish.price).toBe("8.00");
  });

  it("refuses the same screenshot twice for the same outlet", async () => {
    const { createMenuImport } = await import("@/lib/menu-imports");
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(tag)]);
    await expect(createMenuImport(new File([png], "again.png", { type: "image/png" }), outletA, actor)).rejects.toThrow(/already imported/);
  });

  it("rolls back everything when one approved line is invalid", async () => {
    const { applyMenuImport } = await import("@/lib/menu-imports");
    const lines = await owner`select id, kind from app.menu_import_lines where import_id = ${importId}`;
    const fish = lines.find((l) => l.kind === "updated")!;
    const pasta = lines.find((l) => l.kind === "new")!;
    await expect(applyMenuImport(importId, [
      { lineId: fish.id as string, accept: true, price: "9.00" },
      { lineId: pasta.id as string, accept: true, name: N("Pasta"), price: "6.0.0", categoryId: catId },
    ], null, actor)).rejects.toThrow(/valid price/);
    const [{ n }] = await owner`select count(*)::int as n from app.outlet_menu_availability where outlet_id = ${outletA}`;
    expect(n).toBe(0);
  });

  it("applies only approved lines: outlet price with history, draft new dish, unavailable here; past sales untouched", async () => {
    const { applyMenuImport } = await import("@/lib/menu-imports");
    // A sale of Fish at the old price, recorded before the import.
    const [pm] = await owner`select id from app.payment_methods limit 1`;
    const [sale] = await owner`insert into app.sales_transactions (outlet_id, occurred_at, payment_method_id, subtotal, discount_total, tax_total, total_amount, total_cost, cost_complete, created_by)
                                values (${outletA}, now(), ${pm.id}, 8.00, 0, 0, 8.00, 0, false, ${actor.id}) returning id`;
    await owner`insert into app.sales_transaction_items (transaction_id, menu_item_id, item_name, quantity, unit_price, cost_source, line_total)
                values (${sale.id}, ${items.Fish}, ${N("Fish")}, 1, 8.00, 'unknown', 8.00)`;

    const lines = await owner`select id, kind, menu_item_id from app.menu_import_lines where import_id = ${importId}`;
    const by = (k: string) => lines.find((l) => l.kind === k)!;
    const summary = await applyMenuImport(importId, [
      { lineId: by("updated").id as string, accept: true, price: "9.00" },
      { lineId: by("new").id as string, accept: true, name: N("Pasta"), price: "6.00", categoryId: catId },
      { lineId: lines.find((l) => l.menu_item_id === items.Gone)!.id as string, accept: true },
    ], "Checked with the owner", actor);
    expect(summary).toMatchObject({ created: 1, priceChanges: 1, madeUnavailable: 1 });

    const [fish] = await owner`select m.price::text as base, a.price::text as here from app.menu_items m join app.outlet_menu_availability a on a.menu_item_id = m.id and a.outlet_id = ${outletA} where m.id = ${items.Fish}`;
    expect(fish).toEqual({ base: "8.00", here: "9.00" }); // standard price kept; outlet price set
    const hist = await owner`select price::text, effective_to from app.outlet_menu_price_history where menu_item_id = ${items.Fish} and outlet_id = ${outletA}`;
    expect(hist).toHaveLength(1);
    expect(hist[0].price).toBe("9.00");

    const [pasta] = await owner`select id, status, needs_verification, price::text from app.menu_items where name = ${N("Pasta")}`;
    expect(pasta).toMatchObject({ status: "draft", needs_verification: true, price: "6.00" });
    const avail = await owner`select outlet_id, is_available from app.outlet_menu_availability where menu_item_id = ${pasta.id}`;
    expect(Object.fromEntries(avail.map((a) => [a.outlet_id, a.is_available]))).toMatchObject({ [outletA]: true, [outletB]: false });

    const [gone] = await owner`select is_available from app.outlet_menu_availability where outlet_id = ${outletA} and menu_item_id = ${items.Gone}`;
    expect(gone.is_available).toBe(false);
    const [goneItem] = await owner`select status from app.menu_items where id = ${items.Gone}`;
    expect(goneItem.status).toBe("published"); // never deleted or archived

    const [line] = await owner`select unit_price::text from app.sales_transaction_items where transaction_id = ${sale.id}`;
    expect(line.unit_price).toBe("8.00");
    const [imp] = await owner`select status, review_note from app.menu_imports where id = ${importId}`;
    expect(imp).toEqual({ status: "applied", review_note: "Checked with the owner" });
    const [log] = await owner`select count(*)::int as n from app.audit_logs where resource_id = ${importId} and action = 'menu_import.apply'`;
    expect(log.n).toBe(1);
  });

  it("can't be applied twice", async () => {
    const { applyMenuImport } = await import("@/lib/menu-imports");
    await expect(applyMenuImport(importId, [], null, actor)).rejects.toThrow(/already been applied/);
  });
});
