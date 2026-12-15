import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * The logo in the header always means "home, from the top":
 *  - on the home page it glides back to the very top from anywhere (no reload, no new history entry, no leftover #section),
 *  - on any other page it opens the home page of the SAME language, at the very top,
 *  - new-tab clicks are left to the browser, an open menu panel is closed, and visitors who asked for reduced motion get a jump.
 * Real browser, production build. Four device classes: phone, tablet, laptop and desktop.
 */

const logo = (page: Page) => page.locator("header[data-theme] a[aria-label]").first();
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const maxScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
const jumpTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
const where = (page: Page) => page.evaluate(() => ({ path: location.pathname, hash: location.hash, entries: history.length }));

/** Waits until the page has stopped growing: it streams in behind a loading spinner and its pictures arrive late, so measure it only once it is still. */
async function grown(page: Page) {
  let last = -1;
  let steady = 0;
  await expect.poll(async () => {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    steady = h === last ? steady + 1 : 0;
    last = h;
    return steady >= 4;
  }, { intervals: [100], timeout: 10_000 }).toBe(true);
}

/** Waits until React has taken over the logo, so a click runs the page's own code and not the browser's plain link. */
const hydrated = (page: Page) =>
  page.waitForFunction(() => {
    const a = document.querySelector("header[data-theme] a[aria-label]");
    return !!a && Object.keys(a).some((k) => k.startsWith("__reactProps"));
  });

/** Waits until a smooth scroll has landed (the position stays the same for a quarter of a second). */
async function settled(page: Page) {
  let last = Number.NaN;
  let steady = 0;
  await expect.poll(async () => {
    const y = await scrollY(page);
    steady = y === last ? steady + 1 : 0;
    last = y;
    return steady >= 2;
  }, { intervals: [125], timeout: 10_000 }).toBe(true);
}

/** Starts writing down the scroll position on every frame (read it with trail): this is how a glide is told from a jump. */
const record = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __ys: number[] };
    w.__ys = [];
    const tick = () => { w.__ys.push(Math.round(window.scrollY)); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
const trail = (page: Page) => page.evaluate(() => (window as unknown as { __ys: number[] }).__ys);

const press = (loc: Locator, touch: boolean) => (touch ? loc.tap() : loc.click());

const DEVICES = [
  { name: "phone 390×844", touch: true, use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  { name: "tablet 768×1024", touch: true, use: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true } },
  { name: "laptop 1366×768", touch: false, use: { viewport: { width: 1366, height: 768 } } },
  { name: "desktop 1920×1080", touch: false, use: { viewport: { width: 1920, height: 1080 } } },
] as const;

for (const d of DEVICES) {
  test.describe(`Logo: ${d.name}`, () => {
    test.use(d.use);

    test("on the home page it glides to the very top from deep in the page, without a reload or a new history entry", async ({ page }) => {
      await page.goto("/");
      await hydrated(page);
      await page.evaluate(() => { (window as unknown as { __kept: boolean }).__kept = true; }); // gone if the page were reloaded
      const before = await where(page);
      // Far down, but not past the end: the page is shorter on a tall screen, and its height shifts a little while pictures arrive.
      await grown(page);
      await jumpTo(page, Math.min(1800, (await maxScroll(page)) - 20));
      const start = await scrollY(page);
      expect(start, "the page is long enough to scroll well down").toBeGreaterThan(150);
      await record(page);
      await press(logo(page), d.touch);
      await settled(page);
      expect(await scrollY(page)).toBe(0);
      const ys = await trail(page);
      expect(ys.some((y) => y > 0 && y < start - 40), "it glided (there were stops on the way) instead of jumping").toBe(true);
      expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept), "the page was not reloaded").toBe(true);
      expect(await where(page)).toEqual(before); // same address, and no new history entry
    });

    test("it also glides to the top from just a little way down, and when already at the top it stays put", async ({ page }) => {
      await page.goto("/");
      await hydrated(page);
      for (const y of [40, 300]) {
        await jumpTo(page, y);
        await press(logo(page), d.touch);
        await settled(page);
        expect(await scrollY(page), `from ${y}px`).toBe(0);
      }
      await press(logo(page), d.touch);
      await page.waitForTimeout(300);
      expect(await scrollY(page)).toBe(0);
      expect((await where(page)).path).toBe("/");
    });

    test("it drops a #section from the address, adding no history entry", async ({ page }) => {
      await page.goto("/#journey");
      await hydrated(page);
      await expect.poll(() => scrollY(page)).toBeGreaterThan(300); // opened at the section
      await settled(page);
      const before = await where(page);
      expect(before.hash).toBe("#journey");
      await press(logo(page), d.touch);
      await settled(page);
      const after = await where(page);
      expect(await scrollY(page)).toBe(0);
      expect(after).toEqual({ path: "/", hash: "", entries: before.entries });
    });

    test("from another page it opens the home page of the same language, at the very top", async ({ page }) => {
      const trips: [string, string][] = [
        ["/menu", "/"], ["/our-story", "/"],
        ["/zh/menu", "/zh"], ["/zh/our-story", "/zh"], ["/ms/menu", "/ms"], ["/ta/our-story", "/ta"],
      ];
      for (const [from, to] of trips) {
        await page.goto(from);
        await hydrated(page);
        await grown(page);
        await jumpTo(page, Math.max(0, Math.min(1400, (await maxScroll(page)) - 20)));
        const deep = await scrollY(page);
        expect(deep, `${from} is scrolled before the click`).toBeGreaterThan(100);
        await press(logo(page), d.touch);
        await page.waitForURL((u) => u.pathname === to);
        await settled(page);
        expect(await scrollY(page), `${from} → ${to}`).toBe(0);
        await expect(page.locator("#hero h1")).toBeVisible();
      }
    });

    test("from a language home page it stays in that language and goes to the top", async ({ page }) => {
      await page.goto("/zh");
      await hydrated(page);
      await grown(page);
      await jumpTo(page, Math.round((await maxScroll(page)) * 0.5));
      await press(logo(page), d.touch);
      await settled(page);
      expect(await scrollY(page)).toBe(0);
      expect((await where(page)).path).toBe("/zh");
    });
  });
}

test.describe("Logo: the menu panel", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const toggle = (page: Page) => page.locator('header[data-theme] button[aria-controls="site-menu"]');

  test("an open menu panel closes when the logo is used, on the home page and on other pages", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await jumpTo(page, 1500);
    await toggle(page).tap();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
    await logo(page).tap();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
    await settled(page);
    expect(await scrollY(page)).toBe(0);

    await page.goto("/menu");
    await hydrated(page);
    await toggle(page).tap();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
    await logo(page).tap();
    await page.waitForURL((u) => u.pathname === "/");
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
    await settled(page);
    expect(await scrollY(page)).toBe(0);
  });
});

test.describe("Logo: keyboard, new tabs, reduced motion and feedback", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("Enter on the focused logo goes to the top", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await jumpTo(page, 2000);
    await logo(page).focus();
    await page.keyboard.press("Enter");
    await settled(page);
    expect(await scrollY(page)).toBe(0);
  });

  test("a control-click is left to the browser: it opens the home page in a new tab and this page is not sent to the top", async ({ page, context }) => {
    await page.goto("/");
    await hydrated(page);
    await jumpTo(page, 600);
    expect(await scrollY(page)).toBe(600);
    const [tab] = await Promise.all([context.waitForEvent("page"), logo(page).click({ modifiers: ["ControlOrMeta"] })]);
    await tab.waitForLoadState("domcontentloaded");
    expect(new URL(tab.url()).pathname).toBe("/"); // the click was not taken over: the browser did what a control-click does
    await page.waitForTimeout(600);
    // (Headless Chromium itself nudges the page when a click opens a new tab, with any link, so only "not glided to the top" is asserted.)
    expect(await scrollY(page)).toBeGreaterThan(0);
    await tab.close();
  });

  test("the badge and the name react to the mouse, and the logo dips while it is pressed", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    const feedback = () => page.evaluate(() => {
      const a = document.querySelector<HTMLElement>("header[data-theme] a[aria-label]")!;
      const badge = a.querySelector("img")!;
      return {
        tilt: getComputedStyle(badge).rotate,
        grow: getComputedStyle(badge).scale,
        underline: parseFloat(getComputedStyle(a.querySelector(".brand-name")!, "::after").scale),
        dip: getComputedStyle(a).scale,
      };
    });
    await page.mouse.move(700, 400);
    const rest = await feedback();
    expect(rest.tilt).toBe("none");
    expect(rest.underline).toBe(0);
    expect(rest.dip === "none" || rest.dip === "1").toBe(true);
    await logo(page).hover();
    await expect.poll(async () => (await feedback()).underline).toBe(1);
    const hover = await feedback();
    expect(hover.tilt).toBe("-6deg");
    expect(parseFloat(hover.grow)).toBeGreaterThan(1);
    await page.mouse.down();
    await expect.poll(async () => parseFloat((await feedback()).dip)).toBeLessThan(1);
    await page.mouse.move(700, 400); // let go away from the logo: no click
    await page.mouse.up();
  });
});

/**
 * A move to another page can still be on its way when the logo is pressed: the page the visitor is on stays up until the next one is
 * ready. The last thing pressed should win, as it does for any ordinary link to the home page. The Menu page is held back here until
 * the test lets it through, so "still on its way" is certain, not a matter of timing.
 */
async function holdMenuPage(page: Page) {
  let open!: () => void;
  const held = new Promise<void>((r) => { open = r; });
  await page.route(/\/menu(\?|$)/, async (route) => { await held; await route.continue().catch(() => {}); });
  return open;
}

test.describe("Logo: while another page is still opening", () => {
  test.describe("laptop", () => {
    test.use({ viewport: { width: 1366, height: 768 } });
    for (const [prefix, home] of [["", "/"], ["/zh", "/zh"]] as const) {
      test(`${home}: pressing the logo right after a link to another page takes you home, not on to that page`, async ({ page }) => {
        const letMenuThrough = await holdMenuPage(page);
        await page.goto(home);
        await hydrated(page);
        await grown(page);
        await jumpTo(page, Math.min(1200, (await maxScroll(page)) - 20));
        expect(await scrollY(page), "the page is long enough to scroll well down").toBeGreaterThan(150);
        const before = await where(page);
        await page.locator(`header[data-theme] nav a[href="${prefix}/menu"]`).click();
        expect((await where(page)).path, "the Menu page is still on its way").toBe(home);
        await logo(page).click();
        await settled(page);
        expect(await scrollY(page), "the page glided to the top meanwhile").toBe(0);
        letMenuThrough();
        await page.waitForTimeout(2000); // plenty of time for the held-back page to arrive, had it not been dropped
        expect(await where(page), "the visitor is still on the home page, and no history entry was added").toEqual(before);
        await expect(page.locator("#hero h1")).toBeVisible();
      });
    }
  });

  test.describe("phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    test("the same from the menu panel: choose Menu, then tap the logo", async ({ page }) => {
      const letMenuThrough = await holdMenuPage(page);
      await page.goto("/");
      await hydrated(page);
      await grown(page);
      await jumpTo(page, Math.min(1500, (await maxScroll(page)) - 20));
      expect(await scrollY(page)).toBeGreaterThan(150);
      const before = await where(page);
      const toggle = page.locator('header[data-theme] button[aria-controls="site-menu"]');
      await toggle.tap();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await page.locator('#site-menu a[href="/menu"]').tap();
      expect((await where(page)).path, "the Menu page is still on its way").toBe("/");
      await logo(page).tap();
      await settled(page);
      expect(await scrollY(page)).toBe(0);
      letMenuThrough();
      await page.waitForTimeout(2000);
      expect(await where(page)).toEqual(before);
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
    });
  });

  test.describe("when nothing is on its way", () => {
    test.use({ viewport: { width: 1366, height: 768 } });
    test("a page change that has already arrived does not stop the logo gliding to the top of that page", async ({ page }) => {
      await page.goto("/menu");
      await hydrated(page);
      await logo(page).click();
      await page.waitForURL((u) => u.pathname === "/");
      await hydrated(page);
      await grown(page);
      await jumpTo(page, Math.min(1200, (await maxScroll(page)) - 20));
      const before = await where(page);
      await record(page);
      await logo(page).click();
      await settled(page);
      expect(await scrollY(page)).toBe(0);
      expect((await trail(page)).some((y) => y > 0 && y < 1100), "it glided instead of jumping").toBe(true);
      expect(await where(page), "it stayed on the page: no new entry, no reload").toEqual(before);
    });
  });
});

test.describe("Logo: reduced motion", () => {
  test.use({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });

  test("the jump to the top is instant", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await grown(page);
    const from = Math.min(2500, (await maxScroll(page)) - 10);
    await jumpTo(page, from);
    await record(page);
    await logo(page).click();
    await expect.poll(() => scrollY(page)).toBe(0);
    await page.waitForTimeout(300);
    // From the moment it left where it was, the very next position is the top: no stops on the way.
    const left = (await trail(page)).filter((y) => y !== from);
    expect(left[0]).toBe(0);
  });
});
