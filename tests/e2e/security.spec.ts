import { expect, test } from "@playwright/test";
import { expectNoErrorPage, login, seedUser, testDb } from "./helpers";

test.describe("unauthenticated access", () => {
  for (const path of ["/admin", "/admin/dashboard", "/admin/users", "/admin/audit-logs", "/admin/sales/new"]) {
    test(`${path} redirects to sign-in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login/);
    });
  }
  for (const [method, path] of [
    ["GET", "/api/admin/export/sales?format=csv"],
    ["POST", "/api/admin/documents"],
    ["GET", "/api/admin/documents/00000000-0000-0000-0000-000000000000/file"],
    ["POST", "/api/admin/documents/00000000-0000-0000-0000-000000000000/extract"],
  ] as const) {
    test(`${method} ${path} → 401`, async ({ request, baseURL }) => {
      const res = await request.fetch(path, { method, headers: { origin: baseURL! } });
      expect(res.status()).toBe(401);
    });
  }
  test("state-changing API calls without a same-origin Origin header are refused (CSRF)", async ({ request }) => {
    for (const origin of [undefined, "https://evil.example"]) {
      const res = await request.post("/api/admin/documents", { headers: origin ? { origin } : {} });
      expect(res.status()).toBe(403);
    }
  });
  test("cron endpoint rejects a missing or wrong secret", async ({ request }) => {
    expect((await request.get("/api/cron/maintenance")).status()).toBe(401);
    expect((await request.get("/api/cron/maintenance", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  });
  test("the nightly clean-up runs with the right secret, and every rule in it succeeds", async ({ request }) => {
    const res = await request.get("/api/cron/maintenance", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, enquiries: expect.any(Number), analytics: expect.any(Number), voucherPhonesCleared: expect.any(Number), promotionsEnded: expect.any(Number) });
    expect(body).not.toHaveProperty("failed");
  });
});

test("security headers are set on public and admin pages", async ({ request }) => {
  for (const path of ["/", "/admin/login"]) {
    const res = await request.get(path);
    const h = res.headers();
    expect(h["content-security-policy"], path).toMatch(/default-src 'self'/);
    expect(h["content-security-policy"], path).toMatch(/frame-ancestors 'none'/);
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["referrer-policy"], path).toBeTruthy();
  }
  expect((await request.get("/admin/login")).headers()["x-robots-tag"] ?? "").toMatch(/noindex/);
});

test("public sign-up does not exist", async ({ request }) => {
  for (const path of ["/admin/register", "/admin/signup", "/register", "/signup"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect([307, 308, 404], path).toContain(res.status());
  }
});

test.describe("staff role", () => {
  let staff: { email: string; password: string };
  test.beforeAll(async () => {
    staff = await seedUser("staff");
  });

  test("staff cannot open admin-only pages (server-side 403)", async ({ page }) => {
    await login(page, staff.email, staff.password);
    await expect(page).toHaveURL(/\/admin\/(dashboard|account\/mfa-setup)/);
    test.skip(page.url().includes("mfa-setup"), "staff MFA is required by settings in this database");
    for (const path of ["/admin/users", "/admin/audit-logs", "/admin/settings", "/admin/security"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/admin\/forbidden/);
    }
    // The denials were written to the audit log.
    const sql = testDb();
    try {
      const [r] = await sql`select count(*)::int as n from app.audit_logs where actor_label = ${staff.email} and outcome = 'denied'`;
      expect(r.n).toBeGreaterThanOrEqual(4);
    } finally {
      await sql.end();
    }
  });

  test("staff can open operational pages", async ({ page }) => {
    await login(page, staff.email, staff.password);
    test.skip(page.url().includes("mfa-setup"), "staff MFA is required by settings in this database");
    for (const path of ["/admin/dashboard", "/admin/sales", "/admin/promotions/redeem"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(new RegExp(path.replace(/\//g, "\\/")));
      await expectNoErrorPage(page);
    }
  });

  test("API rejects a cross-origin request even with a valid session", async ({ page }) => {
    await login(page, staff.email, staff.password);
    test.skip(page.url().includes("mfa-setup"), "staff MFA is required by settings in this database");
    const res = await page.request.post("/api/admin/documents", {
      headers: { origin: "https://evil.example" },
      multipart: { file: { name: "r.png", mimeType: "image/png", buffer: Buffer.from("x") } },
    });
    expect(res.status()).toBe(403);
  });

  test("upload rejects a file whose content does not match its type", async ({ page, baseURL }) => {
    await login(page, staff.email, staff.password);
    test.skip(page.url().includes("mfa-setup"), "staff MFA is required by settings in this database");
    const html = Buffer.from("<html><script>alert(1)</script></html>");
    const res = await page.request.post("/api/admin/documents", {
      headers: { origin: baseURL! },
      multipart: { file: { name: "receipt.png", mimeType: "image/png", buffer: html } },
    });
    expect(res.status()).toBe(400);
    const res2 = await page.request.post("/api/admin/documents", {
      headers: { origin: baseURL! },
      multipart: { file: { name: "evil.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg onload=alert(1)/>") } },
    });
    expect(res2.status()).toBe(400);
  });

  test("staff cannot export the audit log", async ({ page }) => {
    await login(page, staff.email, staff.password);
    test.skip(page.url().includes("mfa-setup"), "staff MFA is required by settings in this database");
    const res = await page.request.get("/api/admin/export/audit?format=csv");
    expect(res.status()).toBe(403);
  });
});

test("account locks after repeated wrong passwords", async ({ page }) => {
  const u = await seedUser("staff");
  for (let i = 0; i < 5; i++) await login(page, u.email, "Wrong-password-123!", false);
  // Even the right password is refused while locked.
  await login(page, u.email, u.password, false);
  await expect(page).toHaveURL(/\/admin\/login/);
  const sql = testDb();
  try {
    const [r] = await sql`select locked_until > now() as locked from app.users where email = ${u.email}`;
    expect(r.locked).toBe(true);
  } finally {
    await sql.end();
  }
});
