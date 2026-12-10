import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { hash } from "@node-rs/argon2";
import { expect, type Page } from "@playwright/test";
import { totp } from "../../src/lib/auth/totp";

// Owner connection to the TEST database, used only to seed accounts.
export function testDb() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL must point at the local test database");
  if (/supabase\.co|pooler\.supabase/.test(url)) throw new Error("Refusing to run e2e tests against a Supabase (production) database");
  return postgres(url, { max: 1, onnotice: () => {} });
}

export const uniq = () => randomBytes(4).toString("hex");

export async function seedUser(role: "admin" | "staff" | "user", opts: { mustChange?: boolean } = {}) {
  const sql = testDb();
  const email = `e2e-${role}-${uniq()}@example.test`;
  const password = `E2e-${randomBytes(9).toString("base64url")}!x9`;
  try {
    await sql`insert into app.users (email, full_name, password_hash, role_id, status, must_change_password)
              values (${email}, ${"E2E " + role}, ${await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 })},
                      ${role}, 'active', ${opts.mustChange ?? false})`;
  } finally {
    await sql.end();
  }
  return { email, password };
}

/** Signs in. With expectSuccess (default) waits until we have left the login form. */
export async function login(page: Page, email: string, password: string, expectSuccess = true) {
  await page.goto("/admin/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  if (expectSuccess) await page.waitForURL((u) => u.pathname !== "/admin/login");
  else await expect(page.getByText(/incorrect email or password|too many sign-in attempts/i)).toBeVisible();
}

/** A code for the NEXT 30-s step, so replay protection never rejects a reused step. */
export const nextCode = (secret: string, offsetSteps = 1) => totp(secret, Date.now() + offsetSteps * 30_000);

/** Full enrolment for an account that must enrol MFA. Returns the TOTP secret and recovery codes. */
export async function enrolMfa(page: Page): Promise<{ secret: string; recovery: string[] }> {
  await expect(page).toHaveURL(/\/admin\/account\/mfa-setup/);
  const secret = (await page.locator("code").first().innerText()).replace(/\s+/g, "");
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: /turn on two-factor/i }).click();
  await expect(page.getByText(/save these recovery codes/i)).toBeVisible();
  const recovery = await page.locator("ul li.select-all").allInnerTexts();
  await page.getByRole("link", { name: /continue/i }).click();
  return { secret, recovery };
}

export async function expectNoErrorPage(page: Page) {
  await expect(page.getByText("Something went wrong in the kitchen")).toHaveCount(0);
  await expect(page.locator("h1").first()).toBeVisible();
}

/** Answers the second-factor prompt and waits for the dashboard. */
export async function passMfa(page: Page, code: string) {
  await expect(page).toHaveURL(/\/admin\/login\/mfa/);
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
}
