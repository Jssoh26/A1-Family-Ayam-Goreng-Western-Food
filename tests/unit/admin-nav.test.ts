import { describe, expect, it } from "vitest";
import { NAV, activeHref } from "@/components/admin/nav";
import { PERMISSIONS } from "@/lib/auth/permissions";

// Every admin page that was in the sidebar before it was grouped. None may be dropped.
const BEFORE = [
  "/admin/dashboard", "/admin/analytics", "/admin/sales", "/admin/expenses", "/admin/receipts", "/admin/menu", "/admin/outlets",
  "/admin/promotions", "/admin/enquiries", "/admin/content", "/admin/reviews", "/admin/reviews/google", "/admin/instagram",
  "/admin/users", "/admin/audit-logs", "/admin/security", "/admin/settings",
];

describe("admin navigation", () => {
  const items = NAV.flatMap((g) => g.items);
  it("keeps every previous destination, once", () => {
    const hrefs = items.map((i) => i.href);
    for (const h of BEFORE) expect(hrefs, h).toContain(h);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it("only requires permissions that exist", () => {
    const known = new Set<string>(PERMISSIONS);
    for (const i of items) expect(known.has(i.perm), `${i.href} needs ${i.perm}`).toBe(true);
  });
  it("has no empty groups and gives each group an icon", () => {
    for (const g of NAV) { expect(g.items.length).toBeGreaterThan(0); expect(g.icon).toBeTruthy(); }
  });
  it("highlights the most specific page", () => {
    expect(activeHref(NAV, "/admin/reviews/google")).toBe("/admin/reviews/google");
    expect(activeHref(NAV, "/admin/reviews")).toBe("/admin/reviews");
    expect(activeHref(NAV, "/admin/menu/abc-123")).toBe("/admin/menu");
    expect(activeHref(NAV, "/admin/menu/categories")).toBe("/admin/menu/categories");
    expect(activeHref(NAV, "/admin/nope")).toBeNull();
  });
});
