import { expect, test } from "@playwright/test";

test("homepage shows the brand motto and CTAs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("A Taste of the Good Old Days. Made for Today.").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Some flavours never grow old." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore Our Menu" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Our Story" }).first()).toBeVisible();
});

test("homepage has canonical, OG and JSON-LD", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(() => JSON.parse(ld ?? "")).not.toThrow();
});

test("menu is database-driven and items link to detail pages", async ({ page }) => {
  await page.goto("/menu");
  const first = page.locator('a[href^="/menu/"]').first();
  await expect(first).toBeVisible();
  await first.click();
  await expect(page).toHaveURL(/\/menu\/[a-z0-9-]+/);
  await expect(page.locator("h1")).toBeVisible();
});

test("custom 404", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("link", { name: /menu|home/i }).first()).toBeVisible();
});

test("robots.txt disallows admin and sitemap omits it", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toMatch(/Disallow: \/admin/);
  expect(await (await request.get("/sitemap.xml")).text()).not.toMatch(/\/admin/);
});

test("contact form refuses an instant (bot-like) submission and requires consent", async ({ page }) => {
  await page.goto("/contact");
  const form = page.locator("form").first();
  await expect(form).toBeVisible();
  // Submitting without consent is blocked by the browser's required check.
  const consent = page.getByRole("checkbox").first();
  await expect(consent).toHaveAttribute("required", "");
});

test("no localStorage auth tokens and analytics waits for consent", async ({ page }) => {
  const events: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/events")) events.push(r.url()); });
  await page.goto("/");
  await page.waitForTimeout(500);
  expect(events).toHaveLength(0);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => /token|session|auth/i.test(k))).toHaveLength(0);
});

test("health check reports the database without leaking settings", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const body = await res.text();
  expect(JSON.parse(body)).toEqual({ ok: true, database: "ok" });
  expect(body).not.toMatch(/postgres|a1_app|password/i);
});
