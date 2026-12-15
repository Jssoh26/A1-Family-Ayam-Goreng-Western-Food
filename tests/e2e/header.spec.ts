import { expect, test, type Page } from "@playwright/test";

/**
 * The header's brand name: "A1 Family Ayam Goreng & Western Food" is ONE line in ONE style (font, weight, size, colour) at every screen width,
 * level with the badge and the buttons, never touching them, never making the page scroll sideways. Real browser, production build.
 */
const NAME = "A1 Family Ayam Goreng & Western Food";

/** How the brand name looks right now, measured in the page. */
const brand = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector("header[data-theme]")!;
    const name = document.querySelector<HTMLElement>(".brand-name")!;
    const range = document.createRange();
    range.selectNodeContents(name);
    const text = range.getBoundingClientRect();
    const style = getComputedStyle(name);
    const burger = document.querySelector('button[aria-controls="site-menu"]')!.getBoundingClientRect();
    const langButton = [...header.querySelectorAll<HTMLElement>("button[aria-controls]")].find((b) => b.getAttribute("aria-controls") !== "site-menu")!;
    const lang = langButton.offsetParent === null ? null : langButton.getBoundingClientRect();
    const badge = header.querySelector("img")!.getBoundingClientRect();
    const centre = (r: DOMRect) => r.top + r.height / 2;
    return {
      text: name.textContent,
      children: name.childElementCount,
      lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size,
      size: parseFloat(style.fontSize),
      family: style.fontFamily,
      weight: style.fontWeight,
      color: style.color,
      gapToButtons: Math.min(burger.left, lang ? lang.left : Infinity) - text.right,
      offCentre: Math.abs(centre(text) - centre(badge)),
      burgerOffCentre: Math.abs(centre(burger) - centre(badge)),
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      headerOverflow: header.scrollWidth - header.clientWidth,
      height: Math.round(header.getBoundingClientRect().height),
      langShown: lang !== null,
    };
  });

async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(path);
  await page.locator(".brand-name").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

const WIDTHS = [320, 340, 360, 375, 390, 412, 430, 479, 480, 540, 600, 639, 640, 768, 1024, 1279, 1280, 1366, 1920];

test.describe("Header brand name", () => {
  for (const width of WIDTHS) {
    test(`${width}px: one line, one style, level with the buttons, nothing overlapping or overflowing`, async ({ page }) => {
      await open(page, "/", width);
      const b = await brand(page);
      expect(b.text).toBe(NAME);
      expect(b.children, "plain text in a single element, so one style").toBe(0);
      expect(b.lines, "one line").toBe(1);
      expect(b.family).toMatch(/fraunces/i);
      expect(b.weight).toBe("700");
      expect(b.gapToButtons, "clear of the buttons").toBeGreaterThanOrEqual(4);
      expect(b.offCentre, "level with the badge").toBeLessThanOrEqual(2.5);
      expect(b.burgerOffCentre, "the buttons are level with the badge").toBeLessThanOrEqual(1);
      expect(b.pageOverflow, "the page does not scroll sideways").toBeLessThanOrEqual(0);
      expect(b.headerOverflow, "the bar does not overflow").toBeLessThanOrEqual(0);
      // Readable on small phones, and full size wherever there is room.
      expect(b.size).toBeGreaterThanOrEqual(width >= 375 ? 12 : 9.5);
      if (width >= 600) expect(b.size).toBe(18);
      // Portrait phones give the bar to the name (the language list is in the menu); from 480px the language button is back.
      expect(b.langShown).toBe(width >= 480);
    });
  }

  test("the style does not change between the white bar and the dark bar, and neither does the bar's size", async ({ page }) => {
    for (const width of [320, 390, 768, 1280]) {
      await open(page, "/", width);
      const light = await brand(page);
      await page.evaluate(() => window.scrollTo({ top: 500, behavior: "instant" }));
      await expect(page.locator('header[data-theme="dark"]')).toBeAttached();
      await page.waitForTimeout(450); // the colours fade over 300ms
      const dark = await brand(page);
      expect({ ...dark, color: "", gapToButtons: 0 }, `${width}px`).toEqual({ ...light, color: "", gapToButtons: 0 });
      expect(Math.abs(dark.gapToButtons - light.gapToButtons)).toBeLessThan(1);
      expect(dark.color, "light text on the dark bar").not.toBe(light.color);
    }
  });

  for (const lang of ["zh", "ms", "ta"]) {
    for (const width of [320, 375, 480, 768]) {
      test(`/${lang} at ${width}px: the name is still one line and clear of the buttons`, async ({ page }) => {
        await open(page, `/${lang}`, width);
        const b = await brand(page);
        expect(b.text).toBe(NAME); // a proper name: the same in every language
        expect(b.lines).toBe(1);
        expect(b.gapToButtons).toBeGreaterThanOrEqual(4);
        expect(b.pageOverflow).toBeLessThanOrEqual(0);
        expect(b.headerOverflow).toBeLessThanOrEqual(0);
      });
    }
  }

  test("on a portrait phone the language list is the first thing in the menu panel (clear of the analytics notice), and choosing a language works from there", async ({ page }) => {
    await open(page, "/", 375);
    await expect(page.getByRole("link", { name: /A1 Family Ayam Goreng & Western Food, home/ })).toBeVisible();
    await page.locator('button[aria-controls="site-menu"]').click();
    const panel = page.locator("#site-menu");
    await expect(panel.getByRole("link", { name: "English" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Bahasa Melayu" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "தமிழ்" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "中文" }), "one list, not two").toHaveCount(1);
    // The list sits above the page links.
    const listTop = (await panel.getByRole("link", { name: "中文" }).boundingBox())!.y;
    const firstLinkTop = (await panel.getByRole("link", { name: /^Menu/ }).boundingBox())!.y;
    expect(listTop).toBeLessThan(firstLinkTop);
    // The analytics notice (fixed to the bottom of a first visit's screen) must not be in the way of it: a real click has to land.
    await panel.getByRole("link", { name: "中文" }).click({ timeout: 8000 });
    await expect(page).toHaveURL(/\/zh\/?$/);
    await page.locator(".brand-name").waitFor({ state: "attached" });
    expect((await brand(page)).lines).toBe(1);
  });

  test("from 480px the language button is in the bar and the panel keeps its list at the bottom", async ({ page }) => {
    await open(page, "/", 768);
    await expect(page.locator('header button[aria-controls]:not([aria-controls="site-menu"])')).toBeVisible();
    await page.locator('button[aria-controls="site-menu"]').click();
    const panel = page.locator("#site-menu");
    await expect(panel.getByRole("link", { name: "中文" }), "one list, not two").toHaveCount(1);
    const listTop = (await panel.getByRole("link", { name: "中文" }).boundingBox())!.y;
    const firstLinkTop = (await panel.getByRole("link", { name: /^Menu/ }).boundingBox())!.y;
    expect(listTop).toBeGreaterThan(firstLinkTop);
  });
});
