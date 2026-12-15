import { expect, test, type Page } from "@playwright/test";

/**
 * Every main public page on the screens people really use: a small phone, two common phones, a tablet upright and sideways, a laptop
 * and a big desktop. For each load: nothing scrolls sideways, nothing logs a console error or fails to load from this site, every
 * picture that has loaded is a real picture, and (on touch screens) everything a finger has to hit is at least 44 px each way: buttons,
 * form fields, menus, footer links, links that stand on their own and the map's zoom buttons. (Links that are words inside a sentence are
 * left alone, as WCAG 2.5.8 allows.)
 * Real Chromium on the production build; the phones and tablets are emulated (screen size, pixel ratio, touch), not real devices.
 */

const PROFILES = [
  { name: "small phone 320×658", width: 320, height: 658, touch: true },
  { name: "iPhone 390×844", width: 390, height: 844, touch: true },
  { name: "Android 412×915", width: 412, height: 915, touch: true },
  { name: "tablet upright 768×1024", width: 768, height: 1024, touch: true },
  { name: "tablet sideways 1024×768", width: 1024, height: 768, touch: true },
  { name: "laptop 1366×768", width: 1366, height: 768, touch: false },
  { name: "desktop 1920×1080", width: 1920, height: 1080, touch: false },
] as const;

const PAGES = ["/", "/menu", "/our-story", "/outlets", "/promotions", "/reviews", "/contact", "/privacy", "/ta"];
/** Big screens have room to spare, so a few pages are enough there. */
const BIG_SCREEN_PAGES = ["/", "/menu", "/our-story", "/contact"];

/** Collects what the browser reports about THIS site (third-party embeds are outside our control and are not counted). */
function watch(page: Page, origin: string) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`script error: ${String(e).slice(0, 140)}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const url = m.location().url;
    if (!url || url.startsWith(origin)) problems.push(`console error: ${m.text().slice(0, 140)}`);
  });
  page.on("response", (r) => {
    if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url().replace(origin, "").slice(0, 100)}`);
  });
  return problems;
}

for (const p of PROFILES) {
  test.describe(`Screens: ${p.name}`, () => {
    test.use({ viewport: { width: p.width, height: p.height }, hasTouch: p.touch, isMobile: p.touch });

    for (const path of p.touch ? PAGES : BIG_SCREEN_PAGES) {
      test(`${path}: fits the screen, loads cleanly${p.touch ? " and has finger-sized controls" : ""}`, async ({ page, baseURL }) => {
        const problems = watch(page, new URL(baseURL!).origin);
        await page.goto(path, { waitUntil: "load" });
        await page.locator("main").first().waitFor({ state: "visible" });
        // Scroll through once so the pictures further down are asked for, then let them arrive.
        const total = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < total; y += Math.max(300, p.height * 0.8)) {
          await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
          await page.waitForTimeout(60);
        }
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForTimeout(700);

        const r = await page.evaluate((touch) => {
          const overflow = document.documentElement.scrollWidth - window.innerWidth;
          // A picture that has finished loading but has no pixels is broken. (A lazy one that has not been asked for yet is not.)
          const broken = [...document.images]
            .filter((i) => i.currentSrc && i.complete && i.naturalWidth === 0)
            .map((i) => i.currentSrc.slice(-80));
          const small: string[] = [];
          if (touch) {
            const sel = "header a, header button, main button, main a, footer a, main summary, main select, main textarea, main input:not([type=hidden]), nav a, .leaflet-bar a";
            for (const el of document.querySelectorAll<HTMLElement>(sel)) {
              if (el.closest("[aria-hidden='true']") || el.classList.contains("sr-only") || el.matches("a[href='#main']")) continue;
              const cs = getComputedStyle(el);
              if (cs.display === "none" || cs.visibility === "hidden") continue;
              // A link that is a few words inside a sentence is not a button (WCAG 2.5.8 makes the same exception). A link that stands on its own is.
              if (cs.display === "inline" && [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) continue;
              // A checkbox is hit through its label (the whole row), so measure that.
              const box = (el.matches("input[type=checkbox], input[type=radio]") ? el.closest("label") ?? el : el).getBoundingClientRect();
              if (box.width === 0 || box.height === 0) continue;
              if (box.width < 44 || box.height < 44) small.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 24)}" ${Math.round(box.width)}×${Math.round(box.height)}`);
            }
          }
          return { overflow, broken, small };
        }, p.touch);

        expect(r.overflow, "no sideways scrolling").toBeLessThanOrEqual(0);
        expect(r.broken, "no broken pictures").toEqual([]);
        expect(problems, "nothing reported by the browser").toEqual([]);
        if (p.touch) expect(r.small, "controls are at least 44 × 44 px").toEqual([]);
      });
    }
  });
}
