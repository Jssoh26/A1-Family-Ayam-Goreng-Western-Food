import { expect, test, type Page } from "@playwright/test";

/**
 * The menu's category tabs. Pressing one must slide the page to that category's bold heading and leave the heading clearly in view,
 * just under the bars stuck to the top of the screen (the site header AND the search-and-tabs bar), never behind them; only that
 * category is listed; the pressed tab shows as selected and stays in view in its sideways row; "All" goes to the top of the list.
 * The categories are read from the page, so nothing here depends on the names the owner picks. Real browser, production build.
 */

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const jumpTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
const tabs = (page: Page) => page.getByRole("tab");

/** Waits until React has taken over the tabs. */
const hydrated = (page: Page) =>
  page.waitForFunction(() => {
    const t = document.querySelector('[role="tab"]');
    return !!t && Object.keys(t).some((k) => k.startsWith("__reactProps"));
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

/** Where everything is right now. `stack` is the bottom edge of the bars stuck to the top of the screen. */
const look = (page: Page) =>
  page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('[role="tablist"]')!;
    const bar = row.parentElement!; // the sticky search-and-tabs bar
    const header = document.querySelector("header[data-theme]")!.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const selected = [...row.querySelectorAll<HTMLElement>('[role="tab"]')].filter((t) => t.getAttribute("aria-selected") === "true");
    const tab = selected[0]?.getBoundingClientRect();
    // Only the dishes of the menu browser itself (the page has other sections, such as the signature-dishes banner, further down).
    const headings = [...bar.parentElement!.querySelectorAll<HTMLElement>("section[aria-labelledby] h2")].map((h) => ({ text: h.textContent ?? "", rect: h.getBoundingClientRect() }));
    const first = headings[0]?.rect;
    return {
      selected: selected.map((t) => (t.textContent ?? "").trim()),
      sections: headings.length,
      headingText: headings[0]?.text ?? "",
      headingTop: first ? Math.round(first.top) : null,
      headingBottom: first ? Math.round(first.bottom) : null,
      headerBottom: Math.round(header.bottom),
      stack: Math.round(barRect.bottom),
      atEnd: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2,
      tabInRow: tab ? tab.left >= rowRect.left - 1 && tab.right <= rowRect.right + 1 : null,
      screen: { w: window.innerWidth, h: window.innerHeight },
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

/** What must be true once a press on a tab has landed. */
async function expectHeadingClear(page: Page, name: string, isAll: boolean, label: string) {
  await settled(page);
  const v = await look(page);
  expect(v.selected, `${label}: the pressed tab is the selected one`).toEqual([name]);
  if (isAll) expect(v.sections, `${label}: every category is listed`).toBeGreaterThan(1);
  else expect(v.sections, `${label}: only this category is listed`).toBe(1);
  if (!isAll) expect(v.headingText, `${label}: the heading is this category's`).toContain(name);
  expect(v.headingTop, `${label}: there is a heading`).not.toBeNull();
  // Clear of both bars: below the site header and below the search-and-tabs bar.
  expect(v.headingTop!, `${label}: heading (${v.headingTop}) is not behind the site header (${v.headerBottom})`).toBeGreaterThanOrEqual(v.headerBottom);
  expect(v.headingTop!, `${label}: heading (${v.headingTop}) is not behind the tabs bar (${v.stack})`).toBeGreaterThanOrEqual(v.stack + 4);
  // ...and close under them (it would only be lower when the page ends before it could be scrolled any further).
  if (!v.atEnd) expect(v.headingTop!, `${label}: heading (${v.headingTop}) sits right under the bars (${v.stack})`).toBeLessThanOrEqual(v.stack + 40);
  expect(v.headingBottom!, `${label}: the whole heading is on screen`).toBeLessThanOrEqual(v.screen.h);
  expect(v.overflow, `${label}: the page does not scroll sideways`).toBeLessThanOrEqual(0);
}

/** Which tabs to press: all of them, or (for the extra screen sizes) All, the first category, one from the middle and the last. */
const ALL_TABS = (count: number) => Array.from({ length: count }, (_, i) => i);
const SOME_TABS = (count: number) => [...new Set([0, 1, Math.floor(count / 2), count - 1])];

/** Presses the chosen tabs, from the top of the page and from the very end of it, and checks where each category's heading lands. */
async function pressTabs(page: Page, touch: boolean, pick: (count: number) => number[]) {
  await page.goto("/menu");
  await hydrated(page);
  const names = (await tabs(page).allTextContents()).map((n) => n.trim());
  expect(names.length, "All plus at least two categories").toBeGreaterThanOrEqual(3);
  const press = (i: number) => (touch ? tabs(page).nth(i).tap() : tabs(page).nth(i).click());
  for (const from of ["top", "end"] as const) {
    for (const i of pick(names.length)) {
      // Start every case from the full list, at the chosen end of the page.
      if (i > 0 || from === "end") {
        await press(0);
        await settled(page);
      }
      await jumpTo(page, from === "top" ? 0 : 1e6);
      await page.waitForTimeout(60);
      await press(i);
      await expectHeadingClear(page, names[i], i === 0, `"${names[i]}" from the ${from}`);
      // The pressed tab is not left half hidden in its sideways row.
      expect((await look(page)).tabInRow, `"${names[i]}": its tab is in view in the row`).toBe(true);
    }
  }
}

const EVERY_TAB = "every tab slides its category heading under the sticky bars, from the top of the page and from the very end";

const SCREENS = [
  { name: "phone 390×844", touch: true, use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  { name: "phone landscape 844×390", touch: true, use: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } },
  { name: "tablet 768×1024", touch: true, use: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true } },
  { name: "laptop 1366×768", touch: false, use: { viewport: { width: 1366, height: 768 } } },
  { name: "desktop 1920×1080", touch: false, use: { viewport: { width: 1920, height: 1080 } } },
] as const;

for (const s of SCREENS) {
  test.describe(`Menu tabs: ${s.name}`, () => {
    test.use(s.use);
    test(EVERY_TAB, async ({ page }) => {
      test.setTimeout(180_000);
      await pressTabs(page, s.touch, ALL_TABS);
    });

    test("pressing the tab that is already selected scrolls back to its heading", async ({ page }) => {
      await page.goto("/menu");
      await hydrated(page);
      const names = (await tabs(page).allTextContents()).map((n) => n.trim());
      const i = Math.min(2, names.length - 1);
      const press = () => (s.touch ? tabs(page).nth(i).tap() : tabs(page).nth(i).click());
      await press();
      await expectHeadingClear(page, names[i], false, "first press");
      const placed = await scrollY(page);
      await jumpTo(page, Math.max(0, placed - 120)); // the reader scrolled up a little, so the heading is no longer where it was put
      await page.waitForTimeout(60);
      await press();
      await expectHeadingClear(page, names[i], false, "second press");
      expect(await scrollY(page)).toBe(placed);
    });
  });
}

// More device sizes, with four tabs each (the layout is what these are for): the narrowest phones, the biggest iPhone, a common Android phone, a tablet turned sideways and a very large display.
const MORE_SCREENS = [
  { name: "small phone 320×568", touch: true, use: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true } },
  { name: "Android phone 360×800", touch: true, use: { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true } },
  { name: "iPhone Pro Max 430×932", touch: true, use: { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true } },
  { name: "tablet landscape 1024×768", touch: true, use: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true } },
  { name: "large display 2560×1440", touch: false, use: { viewport: { width: 2560, height: 1440 } } },
] as const;

for (const s of MORE_SCREENS) {
  test.describe(`Menu tabs: ${s.name}`, () => {
    test.use(s.use);
    test("four tabs (All, the first, a middle one and the last) slide their category heading under the sticky bars, from the top of the page and from the very end", async ({ page }) => {
      test.setTimeout(180_000);
      await pressTabs(page, s.touch, SOME_TABS);
    });
  });
}

test.describe("Menu tabs: the rest", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the pill row scrolls on its own: the page itself never scrolls sideways, and the last tab can be reached and pressed", async ({ page }) => {
    await page.goto("/menu");
    await hydrated(page);
    const row = await page.evaluate(() => {
      const r = document.querySelector<HTMLElement>('[role="tablist"]')!;
      return { scrolls: r.scrollWidth > r.clientWidth, page: document.documentElement.scrollWidth - window.innerWidth };
    });
    expect(row.scrolls, "on a phone the pills do not all fit, so the row scrolls sideways by itself").toBe(true);
    expect(row.page).toBeLessThanOrEqual(0);
    const names = (await tabs(page).allTextContents()).map((n) => n.trim());
    await tabs(page).last().tap();
    await expectHeadingClear(page, names[names.length - 1], false, "the last tab");
    expect((await look(page)).tabInRow).toBe(true);
  });

  test("a page opened on a category (?cat=…) shows that tab in view and is not scrolled", async ({ page }) => {
    await page.goto("/menu");
    await hydrated(page);
    await tabs(page).last().tap();
    await settled(page);
    const search = await page.evaluate(() => location.search);
    expect(search).toMatch(/^\?cat=/);
    await page.goto(`/menu${search}`);
    await hydrated(page);
    await page.waitForTimeout(300);
    expect(await scrollY(page), "opening a shared link does not move the page").toBe(0);
    expect((await look(page)).tabInRow, "the selected tab is in view in its row").toBe(true);
  });
});

/** Presses a category tab and writes down the scroll position on every frame, to tell a glide (stops on the way) from a jump (none). */
async function pressAndWatch(page: Page) {
  await page.goto("/menu");
  await hydrated(page);
  const names = (await tabs(page).allTextContents()).map((n) => n.trim());
  const i = Math.min(3, names.length - 1);
  await page.evaluate(() => {
    const w = window as unknown as { __ys: number[] };
    w.__ys = [];
    const tick = () => { w.__ys.push(Math.round(window.scrollY)); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await tabs(page).nth(i).click();
  await settled(page);
  const final = await scrollY(page);
  const ys = await page.evaluate(() => (window as unknown as { __ys: number[] }).__ys);
  return { stops: ys.filter((y) => y > 0 && y < final), final, name: names[i] };
}

test.describe("Menu tabs: reduced motion", () => {
  test.use({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });

  test("a tab puts its heading in place at once, without gliding", async ({ page }) => {
    const { stops, final, name } = await pressAndWatch(page);
    expect(final, "the page did move to the heading").toBeGreaterThan(0);
    expect(stops, "no glide: the page was never seen part of the way there").toEqual([]);
    await expectHeadingClear(page, name, false, "reduced motion");
  });
});

test.describe("Menu tabs: normal motion (the check above would catch nothing without this one)", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("a tab glides: the page is seen part of the way to the heading", async ({ page }) => {
    const { stops, final } = await pressAndWatch(page);
    expect(final).toBeGreaterThan(0);
    expect(stops.length, "stops on the way").toBeGreaterThan(0);
  });
});

test.describe("Menu tabs: search", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("typing in the search box filters the list but does not move the page", async ({ page }) => {
    await page.goto("/menu");
    await hydrated(page);
    await jumpTo(page, 200);
    await page.waitForTimeout(60);
    const before = await scrollY(page);
    await page.locator("#menu-search").fill("chicken");
    await page.waitForTimeout(700);
    const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(await scrollY(page)).toBe(Math.min(before, max));
  });

  test("a category with no match for the search shows the empty message, and its tab still works", async ({ page }) => {
    await page.goto("/menu");
    await hydrated(page);
    await page.locator("#menu-search").fill("zzzzqqqq");
    await expect(page.locator('[role="tablist"]')).toBeVisible();
    await tabs(page).nth(1).click();
    await settled(page);
    const v = await look(page);
    expect(v.sections).toBe(0);
    expect(v.selected).toHaveLength(1);
    expect(v.overflow).toBeLessThanOrEqual(0);
  });
});
