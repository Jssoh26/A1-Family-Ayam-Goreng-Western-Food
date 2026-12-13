import { describe, expect, it } from "vitest";
import { isAutomatedUserAgent, isPrefetch } from "@/lib/dish-opens";
import {
  HOME_SLOTS, MIN_OPENS, MIN_VISITS, compareDishes, isPubliclyRankable, lastDaysStart, publicRankings, rankWithin,
  resolvePopPeriod, type DishStat,
} from "@/lib/popularity";
import { sgDateString } from "@/lib/periods";

let n = 0;
const dish = (o: Partial<DishStat> & { name: string }): DishStat => ({
  id: `id-${++n}`, slug: o.name.toLowerCase(), nameZh: null, status: "published", isAvailable: true, isFeatured: false, displayOrder: 0,
  categoryId: "cat-main", categoryName: "Mains", categoryOrder: 1, categoryActive: true, course: "main", rankByPopularity: false,
  opens: 10, visits: 5, lastOpened: new Date("2026-12-10T00:00:00Z"), ...o,
});

describe("ranking order", () => {
  it("orders by opens, then visits, then most recent open, then name", () => {
    const a = dish({ name: "A", opens: 10, visits: 5, lastOpened: new Date("2026-12-01") });
    const b = dish({ name: "B", opens: 10, visits: 8, lastOpened: new Date("2026-11-01") });
    const c = dish({ name: "C", opens: 10, visits: 8, lastOpened: new Date("2026-12-05") });
    const d = dish({ name: "D", opens: 12, visits: 1 });
    const e = dish({ name: "E", opens: 10, visits: 8, lastOpened: new Date("2026-12-05") });
    expect([a, b, c, d, e].sort(compareDishes).map((x) => x.name)).toEqual(["D", "C", "E", "B", "A"]);
  });
  it("gives dishes with no opens no rank, and ranks main and side dishes separately", () => {
    const rows = [dish({ name: "M1", opens: 9 }), dish({ name: "M2", opens: 4 }), dish({ name: "S1", opens: 3, course: "side" }), dish({ name: "S2", opens: 20, course: "side" }), dish({ name: "Z", opens: 0 })];
    const r = rankWithin(rows, (d) => d.course);
    expect(r.get(rows[0].id)).toBe(1);
    expect(r.get(rows[1].id)).toBe(2);
    expect(r.get(rows[3].id)).toBe(1); // best side dish is #1 among sides, even above every main dish's count
    expect(r.get(rows[2].id)).toBe(2);
    expect(r.has(rows[4].id)).toBe(false);
  });
});

describe("public rankings", () => {
  it("needs real data: minimum opens and different visits, published, available, active category", () => {
    expect(isPubliclyRankable(dish({ name: "ok", opens: MIN_OPENS, visits: MIN_VISITS }))).toBe(true);
    expect(isPubliclyRankable(dish({ name: "few", opens: MIN_OPENS - 1 }))).toBe(false);
    expect(isPubliclyRankable(dish({ name: "one visitor", opens: 50, visits: 1 }))).toBe(false);
    expect(isPubliclyRankable(dish({ name: "zero", opens: 0, visits: 0 }))).toBe(false);
    expect(isPubliclyRankable(dish({ name: "draft", status: "draft" }))).toBe(false);
    expect(isPubliclyRankable(dish({ name: "sold out", isAvailable: false }))).toBe(false);
    expect(isPubliclyRankable(dish({ name: "hidden cat", categoryActive: false }))).toBe(false);
  });
  it("homepage: top six main dishes only; a newly popular dish enters and the weakest leaves", () => {
    const mains = Array.from({ length: 7 }, (_, i) => dish({ name: `M${i}`, opens: 100 - i * 10 }));
    const side = dish({ name: "Fries", course: "side", opens: 500, rankByPopularity: true });
    const before = publicRankings([...mains, side]).home;
    expect(before).toHaveLength(HOME_SLOTS);
    expect(before.map((h) => h.id)).not.toContain(side.id); // sides never take main slots
    expect(before.map((h) => h.id)).not.toContain(mains[6].id);
    mains[6].opens = 95; // overtakes M1
    const after = publicRankings([...mains, side]).home.map((h) => h.id);
    expect(after).toContain(mains[6].id);
    expect(after).not.toContain(mains[5].id);
    expect(after.indexOf(mains[6].id)).toBe(1);
  });
  it("homepage: unavailable and unpublished dishes drop out even with the most clicks; fewer than six is fine", () => {
    const top = dish({ name: "Top", opens: 999, isAvailable: false });
    const gone = dish({ name: "Gone", opens: 998, status: "archived" });
    const ok = dish({ name: "Ok", opens: 5 });
    expect(publicRankings([top, gone, ok]).home).toEqual([{ id: ok.id, rank: 1 }]);
    expect(publicRankings([dish({ name: "None", opens: 0 })]).home).toEqual([]);
  });
  it("side dishes are ranked only against side dishes, and only in categories listed by popularity", () => {
    const f1 = dish({ name: "Fries", course: "side", categoryId: "sides", rankByPopularity: true, opens: 8 });
    const f2 = dish({ name: "Rings", course: "side", categoryId: "sides", rankByPopularity: true, opens: 20 });
    const f3 = dish({ name: "Slaw", course: "side", categoryId: "sides", rankByPopularity: true, opens: 1 }); // below minimum
    const m = dish({ name: "Burger", opens: 999 });
    const p = publicRankings([f1, f2, f3, m]);
    expect(p.categoryRanks).toEqual({ [f2.id]: 1, [f1.id]: 2 });
    expect(p.rankedCategoryIds).toEqual(["sides"]);
  });
});

describe("reporting periods (Singapore time)", () => {
  it("'last 30 days' starts at SG midnight 29 days before today and ends tomorrow", () => {
    const now = new Date("2026-12-13T17:00:00Z"); // 14 Dec 01:00 in Singapore
    expect(sgDateString(lastDaysStart(30, now))).toBe("2026-11-15");
    const p = resolvePopPeriod("30d", {}, now);
    expect(sgDateString(p.start!)).toBe("2026-11-15");
    expect(sgDateString(p.end)).toBe("2026-12-15");
    expect(p.previous!.end.getTime()).toBe(p.start!.getTime());
    expect(sgDateString(resolvePopPeriod("today", {}, now).start!)).toBe("2026-12-14");
    expect(resolvePopPeriod("all", {}, now).start).toBeNull();
    expect(resolvePopPeriod("bogus", {}, now).key).toBe("30d");
  });
  it("custom ranges are inclusive and never inverted", () => {
    const p = resolvePopPeriod("custom", { from: "2026-12-01", to: "2026-12-07" }, new Date("2026-12-13T00:00:00Z"));
    expect(sgDateString(p.start!)).toBe("2026-12-01");
    expect(sgDateString(new Date(p.end.getTime() - 1))).toBe("2026-12-07");
    const inv = resolvePopPeriod("custom", { from: "2026-12-10", to: "2026-12-01" });
    expect(inv.end.getTime()).toBeGreaterThan(inv.start!.getTime());
  });
});

describe("what is not a customer click", () => {
  it("rejects bots, scripts, previews and missing user agents", () => {
    const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
    expect(isAutomatedUserAgent(chrome)).toBe(false);
    for (const ua of [null, "", "curl/8.5", "python-requests/2.31", "Googlebot/2.1 (+http://www.google.com/bot.html)", "Mozilla/5.0 HeadlessChrome/126", "WhatsApp/2.23", "node-fetch/1.0 (+https://github.com/bitinn/node-fetch)", "Mozilla/5.0 (compatible; AhrefsBot/7.0)"]) {
      expect(isAutomatedUserAgent(ua), String(ua)).toBe(true);
    }
  });
  it("rejects prefetch and prerender requests", () => {
    expect(isPrefetch(new Headers({ "sec-purpose": "prefetch;prerender" }))).toBe(true);
    expect(isPrefetch(new Headers({ purpose: "prefetch" }))).toBe(true);
    expect(isPrefetch(new Headers())).toBe(false);
  });
});
