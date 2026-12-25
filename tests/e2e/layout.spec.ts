// The page as a whole: one width for header, content and footer; a first screen that is complete on real phones (the height the browser
// leaves, not the phone's own); and the notice about statistics, which must not spoil it.
import { expect, test, type Browser, type Page } from "@playwright/test";

const ANSWER = "a1_analytics_consent";
const notice = (page: Page) => page.locator(".notice");
/** Visible height with the browser's bars: iPhone 12 to 16 (Safari), a large iPhone, a Pixel and a small Galaxy (Chrome). */
const PHONES = [[390, 664], [430, 739], [412, 785], [360, 640]] as const;

async function phone(browser: Browser, baseURL: string | undefined, width: number, height: number, answered = false) {
  const context = await browser.newContext({ baseURL, viewport: { width, height }, isMobile: true, hasTouch: true });
  if (answered) await context.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER);
  return { context, page: await context.newPage() };
}

test.describe("one page width", () => {
  test.beforeEach(async ({ context }) => { await context.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER); });
  for (const width of [360, 768, 1024, 1366, 1920]) {
    test(`${width}px: logo, page title and footer start on one line; menu button and "Back to top" end on one line`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/menu", "/outlets", "/reviews", "/contact", "/privacy"]) {
        await page.goto(path);
        await page.locator("main h1").waitFor({ state: "visible" });
        const m = await page.evaluate(() => {
          const box = (e: Element) => e.getBoundingClientRect();
          const header = document.querySelector("header")!, footer = document.querySelector("#site-footer")!;
          const inner = [...document.querySelectorAll(".site-wrap")].map((e) => { const s = getComputedStyle(e), b = box(e); return `${Math.round(b.left + parseFloat(s.paddingLeft))} to ${Math.round(b.right - parseFloat(s.paddingRight))}`; });
          return {
            left: [box(header.querySelector("a img")!.closest("a")!).left, box(document.querySelector("main h1")!).left, box(footer.querySelector("dl")!).left],
            right: [Math.max(...[...header.querySelectorAll("a, button")].map((e) => box(e).right)), box(footer.querySelector('a[href="#top"]')!).right],
            inner: [...new Set(inner)],
          };
        });
        for (const side of [m.left, m.right]) expect(Math.max(...side) - Math.min(...side), `${path}: ${JSON.stringify(m)}`).toBeLessThanOrEqual(2);
        expect(m.inner, `${path}: every section uses the same width`).toHaveLength(1);
      }
    });
  }
});

test.describe("the first screen on a phone", () => {
  for (const [width, height] of PHONES) {
    test(`${width}×${height}: a first-time visitor sees the food, the name, the headline and both buttons, with nothing on top`, async ({ browser, baseURL }) => {
      const { context, page } = await phone(browser, baseURL, width, height);
      for (const path of ["/", "/zh", "/ms"]) {
        await page.goto(path);
        await page.locator("#hero .hero-cta").first().waitFor({ state: "visible" });
        await page.waitForTimeout(1500); // the entrance has finished
        const seen = await page.evaluate(() => ["header a img", ".hero-stage", "#hero-title", "#hero .hero-cta:nth-of-type(1)", "#hero .hero-cta:nth-of-type(2)"].map((s) => {
          const e = document.querySelector(s)!, r = e.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 1));
          return { s, whole: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, bottom: Math.round(r.bottom), open: !top?.closest(".notice, [role=dialog]") };
        }));
        for (const x of seen) expect(x, `${path} ${x.s}`).toMatchObject({ whole: true, open: true });
      }
      await context.close();
    });
  }

  test("Tamil has longer buttons: the main one is still on an iPhone's first screen", async ({ browser, baseURL }) => {
    const { context, page } = await phone(browser, baseURL, 390, 664);
    await page.goto("/ta");
    const main = page.locator("#hero .hero-cta").first();
    await main.waitFor({ state: "visible" });
    await expect.poll(async () => { const b = (await main.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(664);
    await context.close();
  });
});

test.describe("the notice about statistics", () => {
  test("on the home page it waits until the visitor scrolls on, and then stays until it is answered", async ({ page }) => {
    await page.goto("/");
    await page.locator("#hero-title").waitFor({ state: "visible" });
    await page.waitForTimeout(1200);
    await expect(notice(page)).toHaveCount(0);
    await page.mouse.wheel(0, 60); // a small nudge is not "scrolling on"
    await page.waitForTimeout(400);
    await expect(notice(page)).toHaveCount(0);
    await page.mouse.wheel(0, 600);
    await expect(notice(page)).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(300);
    await expect(notice(page)).toBeVisible();
    await notice(page).getByRole("button", { name: "No thanks" }).click();
    await expect(notice(page)).toHaveCount(0);
  });

  test("on every other page it comes at once, and is still there when the visitor goes to the home page", async ({ page }) => {
    await page.goto("/menu");
    await expect(notice(page)).toBeVisible();
    await page.getByRole("banner").locator("a:has(img)").first().click();
    await expect(page).toHaveURL(/\/$/);
    await page.locator("#hero-title").waitFor({ state: "visible" });
    await expect(notice(page)).toBeVisible();
  });

  for (const width of [320, 360, 390]) {
    test(`${width}px: its two answers sit side by side, equally large, in every language`, async ({ browser, baseURL }) => {
      const { context, page } = await phone(browser, baseURL, width, 664);
      for (const path of ["/contact", "/zh/contact", "/ms/contact", "/ta/contact"]) {
        await page.goto(path);
        await notice(page).waitFor({ state: "visible" });
        await page.waitForTimeout(700); // it glides in
        const { box, buttons } = await notice(page).evaluate((n) => {
          const r = (e: Element) => {
            const b = e.getBoundingClientRect();
            const held = document.createRange();
            held.selectNodeContents(e);
            const words = held.getBoundingClientRect(); // also upwards and downwards: three lines in a button made for two
            return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: Math.round(b.width), h: Math.round(b.height), spills: words.left < b.left || words.right > b.right || words.top < b.top || words.bottom > b.bottom };
          };
          return { box: r(n), buttons: [...n.querySelectorAll("button")].map(r) };
        });
        const [yes, no] = buttons;
        expect({ top: no.t, w: no.w, h: no.h }, path).toEqual({ top: yes.t, w: yes.w, h: yes.h });
        expect(yes.h, `${path}: big enough for a finger`).toBeGreaterThanOrEqual(44);
        expect(yes.spills || no.spills || no.r > box.r - 8, `${path}: the words stay inside`).toBe(false);
        expect(box.b - box.t, `${path}: less than half of the screen`).toBeLessThan(664 * 0.45);
      }
      await context.close();
    });
  }
});

test("narrowest phones: an arrow stays with the last word of its link, and the footer's motto keeps to two lines", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER);
  for (const path of ["/", "/zh", "/ta"]) {
    await page.goto(path);
    await page.locator("main h1").waitFor({ state: "visible" });
    const arrows = await page.locator("#site-footer nav a:has(svg), .j-source").evaluateAll((links) => links.map((link) => {
      const arrow = link.querySelector("svg")!.getBoundingClientRect();
      const held = document.createRange();
      held.selectNodeContents(link.querySelector(".whitespace-nowrap")!.firstChild!);
      const words = held.getBoundingClientRect();
      return { text: link.textContent, gap: arrow.left - words.right, level: Math.abs((arrow.top + arrow.bottom) / 2 - (words.top + words.bottom) / 2) };
    }));
    expect(arrows.length, path).toBeGreaterThan(1);
    for (const a of arrows) { expect(a.gap, `${path} ${a.text}`).toBeLessThan(9); expect(a.gap).toBeGreaterThanOrEqual(0); expect(a.level).toBeLessThan(5); }
    const motto = await page.locator("#site-footer p.italic").evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
    expect(Math.round(motto), `${path}: lines of the motto`).toBe(2);
  }
  await context.close();
});

test("the Instagram post arrives without moving the page, and still gets more room when Instagram asks for it", async ({ page }) => {
  // Instagram's frame, played: it reports its height as the real one does (measured in December 2026 at six widths: 1.25 times its width + 208 px).
  let extra = 0;
  await page.route("https://www.instagram.com/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<script>parent.postMessage(JSON.stringify({ type: "MEASURE", details: { height: innerWidth * 1.25 + 208 + ${extra} } }), "*")</script>`,
  }));
  for (const [width, more] of [[320, 0], [412, 0], [1366, 0], [412, 150]] as const) {
    extra = more;
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(page.locator("main h1")).toBeVisible();
    const box = (await page.locator("div:has(> .skeleton-pulse)").elementHandle())!; // the post's place while it waits for Instagram
    const height = () => box.evaluate((e) => (e as HTMLElement).offsetHeight); // the room it takes, whatever its entrance does to the picture of it
    const kept = await height();
    expect(kept, `${width}px: room for a post`).toBeGreaterThan(500);
    await box.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator("div:has(> .skeleton-pulse)"), "the post has arrived").toHaveCount(0);
    expect(Math.abs(await height() - kept - more), `${width}px: how far the page below it moved`).toBeLessThan(2);
  }
});

test("texts without a translation say that they are English, and keep the spacing of English", async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER);
  const look = (e: Element) => { const s = getComputedStyle(e); return { text: e.textContent, height: parseFloat(s.lineHeight) / parseFloat(s.fontSize), style: s.fontStyle }; };
  await page.goto("/our-story");
  await page.locator("main h1").waitFor({ state: "visible" });
  const parts = ["main h1", "main h1 + p", "#site-footer p.italic"];
  const english = [];
  for (const part of parts) english.push(await page.locator(part).first().evaluate(look));
  for (const locale of ["ta", "zh"]) {
    await page.goto(`/${locale}/our-story`);
    await page.locator("main h1").waitFor({ state: "visible" });
    for (const [i, part] of parts.entries()) {
      const here = await page.locator(part).first().evaluate(look);
      if (here.text !== english[i].text) continue; // translated in this database
      await expect(page.locator(part).first(), `${locale} ${part}`).toHaveAttribute("lang", "en-SG");
      expect(here, `${locale} ${part}`).toEqual(english[i]);
    }
  }
});

test("the outlet map: one outlet comes closer, and \"Show both outlets\" brings the other back", async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER);
  await page.goto("/outlets");
  const map = page.locator(".a1-map");
  await map.scrollIntoViewIfNeeded();
  await expect(map.locator(".a1-pin")).toHaveCount(2);
  const inside = () => map.evaluate((m) => { const b = m.getBoundingClientRect(); return [...m.querySelectorAll(".a1-pin")].filter((p) => { const r = p.getBoundingClientRect(); return r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom; }).length; });
  await expect.poll(inside).toBe(2);
  const chosen = page.getByRole("group", { name: "Map of A1 Family outlets" }).getByRole("button");
  await chosen.first().click();
  await expect(chosen.first()).toHaveAttribute("aria-pressed", "true");
  await expect(map.locator(".leaflet-popup")).toBeVisible();
  // Pressed at once, while the map is still zooming in: a quick second press must not be lost.
  await page.getByRole("button", { name: "Show both outlets" }).click();
  await expect.poll(inside).toBe(2);
  await expect(map.locator(".leaflet-popup")).toHaveCount(0);
  await expect(chosen.first()).toHaveAttribute("aria-pressed", "false");
  // At a normal pace, one after the other: the map ends up at the outlet pressed last.
  await chosen.first().click();
  await expect.poll(inside).toBe(1);
  await page.waitForTimeout(500);
  await chosen.nth(1).click();
  await expect(chosen.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => { const [m, p] = [(await map.boundingBox())!, (await map.locator(".a1-pin-active").boundingBox())!]; return Math.abs(p.x + p.width / 2 - (m.x + m.width / 2)) < 40; }).toBe(true);
});
