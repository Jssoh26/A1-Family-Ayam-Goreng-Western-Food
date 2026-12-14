import { expect, test, type Page } from "@playwright/test";

/**
 * Scroll-driven motion on the public site: the "Our Journey" timeline (home page and Our Story page), smooth anchors,
 * reduced motion and horizontal overflow. These run in a real browser against the production build.
 */
const PAGES = [
  { name: "home page", path: "/" },
  { name: "Our Story page", path: "/our-story" },
];

const states = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".j-step")].map((li) => li.dataset.state));
/** Document-y of each milestone's top. */
const tops = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".j-step")].map((li) => li.getBoundingClientRect().top + window.scrollY));
const jumpTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
const expected = (n: number, active: number) => Array.from({ length: n }, (_, i) => (i < active ? "past" : i === active ? "active" : "upcoming"));

/** Waits until a smooth scroll has finished (the position stops changing). */
async function settled(page: Page) {
  let last = -1;
  await expect.poll(async () => {
    const y = await page.evaluate(() => Math.round(window.scrollY));
    const done = y === last;
    last = y;
    return done;
  }, { intervals: [150], timeout: 8000 }).toBe(true);
}

async function openTimeline(page: Page, path: string) {
  await page.goto(path);
  await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
  // Scroll the first milestone into the reading area so the engine is running, then wait for the first state.
  const t = await tops(page);
  expect(t.length).toBeGreaterThanOrEqual(2);
  return t;
}

for (const p of PAGES) {
  test.describe(`Journey timeline: ${p.name}`, () => {
    test("the active milestone follows the scroll position forwards and then backwards", async ({ page }) => {
      const t = await openTimeline(page, p.path);
      const n = t.length;
      // Put each milestone 200px below the top of the screen: that is above the reading line, and the next one is far below it.
      for (let i = 0; i < n; i++) {
        await jumpTo(page, t[i] - 200);
        await expect.poll(() => states(page)).toEqual(expected(n, i));
      }
      for (let i = n - 2; i >= 0; i--) {
        await jumpTo(page, t[i] - 200);
        await expect.poll(() => states(page)).toEqual(expected(n, i));
      }
    });

    test("exactly one year in the navigation is the current step", async ({ page }) => {
      const t = await openTimeline(page, p.path);
      await jumpTo(page, t[1] - 200);
      const nav = page.getByRole("navigation", { name: /journey timeline/i });
      await expect(nav.locator('[aria-current="step"]')).toHaveCount(1);
      await expect(nav.locator('[aria-current="step"]')).toHaveText(/2012/);
    });

    test("clicking a year scrolls to its milestone, clear of the sticky header", async ({ page }) => {
      const t = await openTimeline(page, p.path);
      await jumpTo(page, t[0] - 200);
      const nav = page.getByRole("navigation", { name: /journey timeline/i });
      await nav.getByRole("link", { name: "2019" }).click();
      await settled(page);
      const title = page.locator("#journey-2019 .j-title");
      const header = await page.locator("header[data-theme]").boundingBox();
      const box = await title.boundingBox();
      expect(header && box).toBeTruthy();
      expect(box!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
      expect(box!.y).toBeLessThan(page.viewportSize()!.height * 0.6);
      await expect(nav.locator('[aria-current="step"]')).toHaveText(/2019/);
      await expect.poll(() => states(page)).toEqual(expected(t.length, 2));
      // And back to the first one.
      await nav.getByRole("link", { name: "2000" }).click();
      await settled(page);
      await expect(nav.locator('[aria-current="step"]')).toHaveText(/2000/);
      await expect.poll(() => states(page)).toEqual(expected(t.length, 0));
    });

    test("opening the page at a milestone's address shows that milestone as current", async ({ page }) => {
      await page.goto(`${p.path}#journey-2019`);
      await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
      const n = (await tops(page)).length;
      await expect.poll(() => states(page)).toEqual(expected(n, 2));
      const title = page.locator("#journey-2019 .j-title");
      const header = await page.locator("header[data-theme]").boundingBox();
      expect((await title.boundingBox())!.y).toBeGreaterThanOrEqual(header!.height);
    });

    test("all milestone text is in the page in order, whatever the active state", async ({ page }) => {
      await page.goto(p.path);
      const text = await page.locator(".j-title").allTextContents();
      expect(text.length).toBeGreaterThanOrEqual(2);
      expect(text.every((s) => s.trim().length > 0)).toBe(true);
      // Navigation years match the milestones one for one.
      const years = await page.getByRole("navigation", { name: /journey timeline/i }).getByRole("link").count();
      expect(years).toBe(text.length);
    });
  });
}

test.describe("Journey timeline: phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  for (const p of PAGES) {
    test(`${p.name}: follows the scroll, keeps the milestone clear of the sticky bars and does not scroll sideways`, async ({ page }) => {
      const t = await openTimeline(page, p.path);
      const n = t.length;
      for (let i = 0; i < n; i++) {
        await jumpTo(page, t[i] - 220);
        await expect.poll(() => states(page)).toEqual(expected(n, i));
      }
      const nav = page.getByRole("navigation", { name: /journey timeline/i });
      await nav.getByRole("link", { name: "2012" }).click();
      await settled(page);
      const bar = await page.locator(".j-aside").boundingBox();
      const title = await page.locator("#journey-2012 .j-title").boundingBox();
      expect(title!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("Reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("nothing is hidden, scrolling is instant, and the timeline still tracks the reader", async ({ page }) => {
    await page.goto("/our-story");
    await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
    const behavior = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(behavior).toBe("auto");
    // Everything that would normally wait to be scrolled into view is already shown.
    const hidden = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".reveal")].filter((e) => getComputedStyle(e).opacity !== "1").length);
    expect(hidden).toBe(0);
    const t = await tops(page);
    await jumpTo(page, t[2] - 200);
    await expect.poll(() => states(page)).toEqual(expected(t.length, 2));
  });
});

test.describe("Smooth scrolling and layout", () => {
  test("public pages scroll smoothly, with room under the sticky header for anchors", async ({ page }) => {
    await page.goto("/");
    const css = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return { behavior: s.scrollBehavior, padding: parseFloat(s.scrollPaddingTop), site: document.documentElement.hasAttribute("data-site") };
    });
    expect(css.behavior).toBe("smooth");
    expect(css.site).toBe(true);
    expect(css.padding).toBeGreaterThanOrEqual(72); // the header is 64px (phones) or 72px (sm and up)
  });

  test("a section jump lands below the header, not under it", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => { location.hash = "#journey"; });
    await settled(page);
    const header = await page.locator("header[data-theme]").boundingBox();
    const section = await page.locator("#journey").boundingBox();
    expect(section!.y).toBeGreaterThanOrEqual(header!.height - 1);
  });

  for (const width of [320, 375, 768, 1024, 1280]) {
    test(`no sideways scrolling at ${width}px (home, Our Story, menu)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/our-story", "/menu"]) {
        await page.goto(path);
        // Walk down the page so every reveal has run, then measure.
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < height; y += 700) {
          await jumpTo(page, y);
          await page.waitForTimeout(40);
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
      }
    });
  }
});
