import { expect, test } from "@playwright/test";
import { enrolMfa, expectNoErrorPage, login, nextCode, passMfa, seedUser, testDb } from "./helpers";

// One admin goes through the whole first-sign-in journey, then exercises the
// panel. Serial: later steps depend on earlier ones.
test.describe.configure({ mode: "serial" });

const ADMIN_PAGES = [
  "/admin/dashboard", "/admin/analytics", "/admin/sales", "/admin/sales/new", "/admin/expenses", "/admin/expenses/new",
  "/admin/expenses/categories", "/admin/receipts", "/admin/menu", "/admin/menu/new", "/admin/menu/categories",
  "/admin/outlets", "/admin/outlets/new", "/admin/promotions", "/admin/promotions/new", "/admin/promotions/redeem",
  "/admin/enquiries", "/admin/content", "/admin/content/journey", "/admin/content/press", "/admin/menu/import", "/admin/reviews", "/admin/reviews/google", "/admin/instagram", "/admin/users", "/admin/audit-logs", "/admin/security",
  "/admin/settings", "/admin/account",
];

const REDIRECTS: Record<string, string> = {
  "/admin/expenses/new": "/admin/expenses?create=1", "/admin/menu/new": "/admin/menu?create=1",
  "/admin/outlets/new": "/admin/outlets?create=1", "/admin/promotions/new": "/admin/promotions?create=1",
};

let admin: { email: string; password: string };
let newPassword: string;
let secret: string;
let recovery: string[];

test("first sign-in forces MFA enrolment, then a password change", async ({ page }) => {
  admin = await seedUser("admin", { mustChange: true });
  await login(page, admin.email, admin.password);
  // Admins must enrol MFA before anything else; skipping ahead is redirected back.
  await expect(page).toHaveURL(/\/admin\/account\/mfa-setup/);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/account\/mfa-setup/);
  ({ secret, recovery } = await enrolMfa(page));
  expect(recovery).toHaveLength(8);
  // Then the temporary password must be replaced.
  await expect(page).toHaveURL(/\/admin\/account\/password/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/account\/password/);

  newPassword = `Fresh-${Date.now()}-Kopi!`;
  await page.getByLabel("Current password").fill(admin.password);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
});

test("signing in again requires the TOTP code; a wrong code is rejected", async ({ page }) => {
  await login(page, admin.email, newPassword);
  await expect(page).toHaveURL(/\/admin\/login\/mfa/);
  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(/that code didn't work/i)).toBeVisible();
  await passMfa(page, nextCode(secret));
});

test("every admin page renders without an error", async ({ page }) => {
  await login(page, admin.email, newPassword);
  await passMfa(page, recovery[0]); // TOTP steps can't be reused, so use one-time recovery codes
  for (const path of ADMIN_PAGES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBeLessThan(400);
    // "/new" pages for list-managed records open the list's inline create panel instead.
    const expected = REDIRECTS[path] ?? path;
    await expect(page, path).toHaveURL(new RegExp(expected.replace(/[/?]/g, (c) => "\\" + c)));
    await expectNoErrorPage(page);
    // Admin pages are never indexed.
    await expect(page.locator('meta[name="robots"]').first(), path).toHaveAttribute("content", /noindex/);
  }
});

test("admin records a manual sale; totals are recalculated server-side", async ({ page }) => {
  const sql = testDb();
  try {
    const [item] = await sql`select id, name from app.menu_items where is_available order by name limit 1`;
    test.skip(!item, "no menu items in the database");
    await login(page, admin.email, newPassword);
    await passMfa(page, recovery[1]);

    await page.goto("/admin/sales/new");
    await expectNoErrorPage(page);
    const outlet = page.locator("#outlet");
    const firstOutlet = await outlet.locator("option:not([disabled])").first().getAttribute("value");
    await outlet.selectOption(firstOutlet!);
    await page.locator("#item-0").selectOption(item.id as string);
    await page.locator("#price-0").fill("7.50");
    await page.locator("#qty-0").fill("2");
    await page.locator("#disc").fill("1.00");
    await page.getByRole("button", { name: "Record sale" }).click();
    await expect(page).toHaveURL(/\/admin\/sales\/[0-9a-f-]{36}/);

    const id = new URL(page.url()).pathname.split("/").pop()!;
    const [t] = await sql`select subtotal::text, discount_total::text as discount, total_amount::text as total from app.sales_transactions where id = ${id}`;
    expect(Number(t.subtotal)).toBe(15);
    expect(Number(t.discount)).toBe(1);
    expect(Number(t.total)).toBe(14);
    const [line] = await sql`select unit_price::text, quantity::text, line_total::text from app.sales_transaction_items where transaction_id = ${id}`;
    expect(Number(line.unit_price)).toBe(7.5);
    expect(Number(line.line_total)).toBe(15);
  } finally {
    await sql.end();
  }
});

test("a recovery code works only once", async ({ page }) => {
  await login(page, admin.email, newPassword);
  // recovery[0] was used by "every admin page renders" above.
  await page.getByLabel("Code").fill(recovery[0]);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(/that code didn't work/i)).toBeVisible();
});

test("log out ends the session", async ({ page }) => {
  await login(page, admin.email, newPassword);
  await passMfa(page, recovery[2]); // TOTP steps can't be reused, so use one-time recovery codes
  await page.getByRole("button", { name: /sign out|log out/i }).first().click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login/);
});
