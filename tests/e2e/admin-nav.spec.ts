import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { NAV } from "../../src/components/admin/nav";
import { enrolMfa, expectNoErrorPage, login, seedUser } from "./helpers";

/**
 * The admin sidebar, used the way people use it: every navigation item is pressed in every mode
 * (collapsed rail opened by the mouse, kept open, collapsed rail on a touch screen, phone drawer),
 * and each must load its own page, light up only its own item and leave the URL right. Also the
 * collapse / keep-open button, keyboard, refresh, direct addresses, back and forward, and the staff role.
 * Production build, local test database.
 */

const ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })));
const STATE = path.join("test-results", ".admin-nav-state.json");
const rail = (page: Page) => page.locator("#admin-sidebar");
const railState = (page: Page) => rail(page).getAttribute("data-state");
const railWidth = (page: Page) => rail(page).evaluate((e) => Math.round(e.getBoundingClientRect().width));
/** A navigation item's link (not the logo, which also points at the dashboard). */
const itemLink = (scope: string, href: string) => `${scope} li li > a[href="${href}"]`;
const mainPadLeft = (page: Page) => page.locator("#admin-main").evaluate((e) => Math.round(parseFloat(getComputedStyle(e).paddingLeft)));

/** Collects this site's console errors and uncaught exceptions. */
function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** What must be true once an item has been pressed: its page, its URL, and only its own item lit. */
async function expectOn(page: Page, href: string, scope: string) {
  await page.waitForURL((u) => u.pathname === href);
  await expectNoErrorPage(page);
  await expect(page.locator("main h1").first()).toBeVisible();
  const lit = page.locator(`${scope} a[aria-current="page"]`);
  await expect(lit, `${href}: exactly one item is lit`).toHaveCount(1);
  await expect(lit).toHaveAttribute("href", href);
}

/** Marks the loaded document; a full page reload would wipe the mark, an in-app page change keeps it. */
async function markDocument(page: Page) {
  await page.evaluate(() => { (window as unknown as { __navMark?: number }).__navMark = 1; });
}
async function expectNoReload(page: Page, href: string) {
  expect(await page.evaluate(() => (window as unknown as { __navMark?: number }).__navMark), `${href}: no full page reload`).toBe(1);
}

/** Opens the item's section if it is closed (as a person would: press the section heading). */
async function openSection(page: Page, scope: string, href: string, press: (sel: string) => Promise<void>) {
  const link = page.locator(itemLink(scope, href));
  if (await link.evaluate((a) => !!a.closest("[inert]"))) await press(`${scope} li:has(a[href="${href}"]) > button`);
  await expect(link).toBeVisible();
  await expect.poll(() => link.evaluate((a) => !a.closest("[inert]"))).toBe(true);
}

test.beforeAll(async ({ browser }) => {
  // One admin, signed in once (MFA enrolled); every test reuses the session, so no one-time code is replayed.
  const admin = await seedUser("admin");
  const page = await browser.newPage({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] } });
  await login(page, admin.email, admin.password);
  await enrolMfa(page);
  await page.waitForURL(/\/admin\/dashboard/);
  mkdirSync(path.dirname(STATE), { recursive: true });
  await page.context().storageState({ path: STATE });
  await page.close();
});

test.describe("Admin sidebar: desktop with a mouse", () => {
  test.use({ storageState: STATE, viewport: { width: 1366, height: 768 } });

  test("collapsed by default: an icon rail, the page uses the room, the current section is marked", async ({ page }) => {
    await page.goto("/admin/sales");
    await page.mouse.move(800, 400);
    expect(await railState(page)).toBe("collapsed");
    expect(await railWidth(page)).toBe(72);
    expect(await mainPadLeft(page)).toBe(104); // 72 px rail + gap: nothing sits under it
    await expect(page.getByRole("button", { name: "Keep sidebar open" })).toBeVisible();
    // The current page's section is marked in the rail even while its labels are hidden.
    const icon = page.locator('#admin-sidebar button[aria-label="Money"] span').first();
    expect(await icon.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
    for (const g of NAV) await expect(page.locator(`#admin-sidebar button[aria-label="${g.title}"]`)).toBeVisible();
  });

  test("every item works from the collapsed rail opened by the mouse, and the rail closes again when the mouse leaves", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/admin/dashboard");
    await markDocument(page);
    for (const item of ITEMS) {
      await page.mouse.move(36, 640);
      await expect.poll(() => railState(page), `${item.href}: the rail opens under the mouse`).toBe("peek");
      await openSection(page, "#admin-sidebar", item.href, (sel) => page.locator(sel).click());
      await page.locator(itemLink("#admin-sidebar", item.href)).click();
      await expectOn(page, item.href, "#admin-sidebar");
      await expectNoReload(page, item.href);
      await page.mouse.move(900, 420);
      await expect.poll(() => railState(page), `${item.href}: the rail closes when the mouse leaves`).toBe("collapsed");
    }
    expect(errors).toEqual([]);
  });

  test("the collapse / keep-open button: stays put, never navigates, is remembered, and wins over hover", async ({ page, context }) => {
    await page.goto("/admin/expenses");
    await page.mouse.move(36, 84);
    await expect.poll(() => railState(page)).toBe("peek");
    // Pressed while the rail is open only because of the mouse: it is kept open.
    await page.getByRole("button", { name: "Keep sidebar open" }).click();
    expect(new URL(page.url()).pathname).toBe("/admin/expenses");
    expect(await railState(page)).toBe("open");
    await page.mouse.move(900, 420);
    await page.waitForTimeout(400);
    expect(await railState(page)).toBe("open");
    await expect.poll(() => mainPadLeft(page)).toBe(288); // the page narrows to make room
    expect((await context.cookies()).find((c) => c.name === "a1_admin_nav")?.value).toBe("pinned");
    // After a reload it is open straight away (the server knows), without a flash of the narrow rail.
    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await railState(page)).toBe("open");
    expect(await railWidth(page)).toBe(256);
    // Collapsing with the mouse still on the button collapses at once and stays collapsed under the mouse.
    const btn = page.getByRole("button", { name: "Collapse sidebar" });
    await btn.click();
    expect(new URL(page.url()).pathname).toBe("/admin/expenses");
    await page.waitForTimeout(500);
    expect(await railState(page)).toBe("collapsed");
    await expect.poll(() => mainPadLeft(page)).toBe(104);
    expect((await context.cookies()).find((c) => c.name === "a1_admin_nav")).toBeUndefined();
    // Leaving and coming back opens it on hover again.
    await page.mouse.move(900, 420);
    await page.waitForTimeout(250);
    await page.mouse.move(36, 300);
    await expect.poll(() => railState(page)).toBe("peek");
  });

  test("every item works with the sidebar kept open, and it stays open", async ({ page, context }) => {
    await context.addCookies([{ name: "a1_admin_nav", value: "pinned", url: test.info().project.use.baseURL + "/admin" }]);
    const errors = watchConsole(page);
    await page.goto("/admin/dashboard");
    expect(await railState(page)).toBe("open");
    await markDocument(page);
    for (const item of ITEMS) {
      await openSection(page, "#admin-sidebar", item.href, (sel) => page.locator(sel).click());
      await page.locator(itemLink("#admin-sidebar", item.href)).click();
      await expectOn(page, item.href, "#admin-sidebar");
      await expectNoReload(page, item.href);
      await page.mouse.move(900, 420);
      expect(await railState(page)).toBe("open");
    }
    expect(errors).toEqual([]);
  });

  test("direct addresses, refresh, back and forward keep the right item lit (nested pages too)", async ({ page }) => {
    await page.goto("/admin/reviews/google");
    await expectOn(page, "/admin/reviews/google", "#admin-sidebar"); // not "Reviews" as well
    await page.reload();
    await expectOn(page, "/admin/reviews/google", "#admin-sidebar");
    await markDocument(page); // from here on, every move must stay inside the app
    await page.mouse.move(36, 300);
    await expect.poll(() => railState(page)).toBe("peek");
    await openSection(page, "#admin-sidebar", "/admin/menu/categories", (sel) => page.locator(sel).click());
    await page.locator('#admin-sidebar a[href="/admin/menu/categories"]').click();
    await expectOn(page, "/admin/menu/categories", "#admin-sidebar");
    await expectNoReload(page, "/admin/menu/categories");
    await page.goBack();
    await expectOn(page, "/admin/reviews/google", "#admin-sidebar");
    await expectNoReload(page, "back");
    await page.goForward();
    await expectOn(page, "/admin/menu/categories", "#admin-sidebar");
    await expectNoReload(page, "forward");
    // A page below an item lights that item.
    for (const [deep, item] of [["/admin/content/journey", "/admin/content"], ["/admin/expenses/categories", "/admin/expenses"], ["/admin/promotions/redeem", "/admin/promotions"]]) {
      await page.goto(deep);
      await expectNoErrorPage(page);
      await expect(page.locator('#admin-sidebar a[aria-current="page"]')).toHaveAttribute("href", item);
    }
  });

  test("the keyboard opens the rail and can use every part of it", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await page.mouse.move(900, 420);
    expect(await railState(page)).toBe("collapsed");
    await page.keyboard.press("Tab"); // skip link
    await page.keyboard.press("Tab"); // logo
    await expect.poll(() => railState(page)).toBe("peek");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Keep sidebar open" })).toBeFocused();
    await page.locator('#admin-sidebar button[aria-label="Money"]').focus();
    await page.keyboard.press("Enter");
    await page.locator('#admin-sidebar a[href="/admin/sales"]').focus();
    await page.keyboard.press("Enter");
    await expectOn(page, "/admin/sales", "#admin-sidebar");
  });

  test("with reduced motion turned on, the sidebar opens and closes without animating", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/admin/dashboard");
    await page.mouse.move(900, 420);
    const seconds = (loc: Locator) => loc.first().evaluate((e) =>
      Math.max(...getComputedStyle(e).transitionDuration.split(",").map((d) => parseFloat(d) * (d.trim().endsWith("ms") ? 0.001 : 1))));
    expect(await seconds(rail(page))).toBeLessThan(0.01);
    expect(await seconds(page.locator("#admin-sidebar").getByText("A1 Family Admin", { exact: true }))).toBeLessThan(0.01); // a fading label
    await page.mouse.move(36, 400);
    await expect.poll(() => railState(page)).toBe("peek");
    // Full width by the next frames: the normal 200 ms widening would still be under way at 150 ms.
    await expect.poll(() => railWidth(page), { timeout: 150, intervals: [10] }).toBe(256);
  });
});

for (const size of [{ width: 1024, height: 768 }, { width: 1180, height: 820 }]) {
  test.describe(`Admin sidebar: touch screen ${size.width}×${size.height} (no hover)`, () => {
    test.use({ storageState: STATE, viewport: size, hasTouch: true, isMobile: true });
    // The test browser keeps a virtual mouse at the top-left corner, which is over the rail, and Chromium
    // "hovers" it there while the page lays out. A tablet has no mouse: once the page is open, park it away.
    const openPage = async (page: Page) => { await page.goto("/admin/dashboard"); await page.mouse.move(1000, 700); };

    test("every item can be reached: a tap on a section icon opens the rail, and it closes after the page changes", async ({ page }) => {
      const errors = watchConsole(page);
      await openPage(page);
      // Press without focus or hover, as Safari on an iPad does (a tap there does not focus a button).
      const press = (sel: string) => page.locator(sel).evaluate((el: HTMLElement) => el.click());
      await markDocument(page);
      for (const item of ITEMS) {
        expect(await railState(page)).toBe("collapsed");
        await press(`#admin-sidebar button[aria-label="${item.group}"]`);
        await expect.poll(() => railState(page), `${item.href}: the rail opens`).toBe("peek");
        await expect.poll(() => railWidth(page)).toBe(256);
        await openSection(page, "#admin-sidebar", item.href, press);
        await press(itemLink("#admin-sidebar", item.href));
        await expectOn(page, item.href, "#admin-sidebar");
        await expectNoReload(page, item.href);
        await expect.poll(() => railState(page), `${item.href}: the rail closes after the move`).toBe("collapsed");
      }
      expect(errors).toEqual([]);
    });

    test("an opened rail closes on a tap elsewhere or Escape; real taps work too", async ({ page }) => {
      await openPage(page);
      await page.locator('#admin-sidebar button[aria-label="Business"]').tap();
      await expect.poll(() => railState(page)).toBe("peek");
      await page.touchscreen.tap(900, 500);
      await expect.poll(() => railState(page)).toBe("collapsed");
      await page.locator('#admin-sidebar button[aria-label="Business"]').tap();
      await expect.poll(() => railState(page)).toBe("peek");
      await page.keyboard.press("Escape");
      await expect.poll(() => railState(page)).toBe("collapsed");
      await page.locator('#admin-sidebar button[aria-label="Website"]').tap();
      await page.locator('#admin-sidebar a[href="/admin/instagram"]').tap();
      await expectOn(page, "/admin/instagram", "#admin-sidebar");
      // Kept open on a touch screen: the page makes room and taps navigate.
      await page.getByRole("button", { name: "Keep sidebar open" }).tap();
      expect(await railState(page)).toBe("open");
      await page.locator('#admin-sidebar a[href="/admin/content"]').tap();
      await expectOn(page, "/admin/content", "#admin-sidebar");
      expect(await railState(page)).toBe("open");
    });
  });
}

test.describe("Admin menu on a phone (drawer)", () => {
  test.use({ storageState: STATE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("every item opens its page from the drawer, and the drawer closes after each move", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/admin/dashboard");
    await expect(rail(page)).toBeHidden(); // no desktop rail on a phone
    await markDocument(page);
    for (const item of ITEMS) {
      await page.locator('header button[aria-controls="admin-drawer"]').tap();
      await expect(page.locator("#admin-drawer")).toBeVisible();
      await openSection(page, "#admin-drawer", item.href, (sel) => page.locator(sel).tap());
      await page.locator(itemLink("#admin-drawer", item.href)).tap();
      await page.waitForURL((u) => u.pathname === item.href);
      await expect(page.locator("#admin-drawer")).toHaveCount(0);
      await expectNoErrorPage(page);
      await expectNoReload(page, item.href);
    }
    // Closing without choosing: the backdrop and Escape.
    await page.locator('header button[aria-controls="admin-drawer"]').tap();
    await page.getByRole("button", { name: "Close menu" }).tap({ position: { x: 370, y: 400 } });
    await expect(page.locator("#admin-drawer")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("Admin navigation: permissions", () => {
  test("signed out: an admin page sends you to sign in", async ({ browser }) => {
    const ctx: BrowserContext = await browser.newContext({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();
    await page.goto("/admin/sales");
    await expect(page).toHaveURL(/\/admin\/login/);
    await ctx.close();
  });

  test("staff see only their items, each works, and a hidden page is still refused by the server", async ({ page }) => {
    const staff = await seedUser("staff");
    await login(page, staff.email, staff.password);
    test.skip(page.url().includes("mfa-setup"), "staff MFA is required by settings in this database");
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/admin/dashboard");
    const shown = await page.locator("#admin-sidebar ul ul a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown).not.toContain("/admin/users");
    for (const href of shown) {
      await page.mouse.move(36, 640);
      await expect.poll(() => railState(page)).toBe("peek");
      await openSection(page, "#admin-sidebar", href, (sel) => page.locator(sel).click());
      await page.locator(itemLink("#admin-sidebar", href)).click();
      await expectOn(page, href, "#admin-sidebar");
      await page.mouse.move(900, 420);
    }
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/admin\/forbidden/);
  });
});
