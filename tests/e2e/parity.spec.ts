import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

/**
 * The same animations on every screen. The hero's loops, the mascot, the scroll-driven "Our Journey" line and the smooth scrolling must
 * behave the same on a phone, a tablet, a laptop and a large desktop; the only deliberate difference is the cursor accent, which exists
 * for a mouse only. (Visitors who asked their device for reduced motion get the calm version everywhere: see the second test.)
 * Nothing in the code switches an animation off for a wide screen; this test keeps it that way. Real browser, production build.
 */

interface Device { name: string; opts: BrowserContextOptions; mouse: boolean }
const DEVICES: Device[] = [
  { name: "phone 390×844", opts: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, mouse: false },
  { name: "tablet 768×1024", opts: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true }, mouse: false },
  { name: "laptop 1366×768", opts: { viewport: { width: 1366, height: 768 } }, mouse: true },
  { name: "desktop 1920×1080", opts: { viewport: { width: 1920, height: 1080 } }, mouse: true },
];

/** The names of the infinite animations running inside the hero right now (the food, the steam, the pan, the mascot's float). */
const heroLoops = (page: Page) =>
  page.evaluate(() => {
    const hero = document.querySelector("#hero")!;
    const names = document.getAnimations().flatMap((a) => {
      const effect = a.effect as KeyframeEffect | null;
      const target = effect?.target;
      if (!effect || !target || !hero.contains(target) || effect.getTiming().iterations !== Infinity || a.playState !== "running") return [];
      return [(a as CSSAnimation).animationName];
    });
    return [...new Set(names)].sort();
  });

/** Scrolls through the Journey and writes down, at each position, how far every milestone has arrived and how full each stretch of line is. */
const sweep = (page: Page, order: "down" | "up") =>
  page.evaluate(async (dir) => {
    const root = document.querySelector(".j-root")!;
    const steps = [...root.querySelectorAll<HTMLElement>(".j-step")];
    const h = window.innerHeight;
    const top = root.getBoundingClientRect().top + window.scrollY;
    const from = Math.max(0, top - h);
    const to = top + root.getBoundingClientRect().height;
    const ys = Array.from({ length: 25 }, (_, i) => Math.round(from + ((to - from) * i) / 24));
    if (dir === "up") ys.reverse();
    const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    const rows: { y: number; p: number[]; f: number[] }[] = [];
    for (const y of ys) {
      window.scrollTo({ top: y, behavior: "instant" });
      await frames();
      rows.push({
        y,
        p: steps.map((s) => parseFloat(s.style.getPropertyValue("--p") || "NaN")),
        f: steps.map((s) => parseFloat(s.querySelector<HTMLElement>(".j-seg-fill")!.style.getPropertyValue("--f") || "NaN")),
      });
    }
    return rows.sort((a, b) => a.y - b.y);
  }, order);

async function openHome(browser: Browser, baseURL: string | undefined, d: Device, extra: BrowserContextOptions = {}) {
  const context = await browser.newContext({ baseURL, ...d.opts, ...extra });
  const page = await context.newPage();
  await page.goto("/");
  await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
  return { context, page };
}

const partial = (rows: { p: number[]; f: number[] }[], key: "p" | "f") => rows.some((r) => r[key].some((v) => v > 0.03 && v < 0.97));

test("hero, mascot, Journey and smooth scrolling behave the same on a phone, a tablet, a laptop and a desktop", async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  const seen: { name: string; loops: string[] }[] = [];
  for (const d of DEVICES) {
    const { context, page } = await openHome(browser, baseURL, d);
    try {
      // The hero: the food, the steam and the mascot's float all run; the mascot has said its one-off hello.
      await expect.poll(async () => (await heroLoops(page)).length, { message: `${d.name}: the hero loops start`, timeout: 15_000 }).toBeGreaterThanOrEqual(5);
      const loops = await heroLoops(page);
      seen.push({ name: d.name, loops });
      expect(await page.locator("#hero .float-loop[data-on]").count(), `${d.name}: the mascot floats`).toBeGreaterThan(0);
      await expect(page.locator("#hero .mascot-hello[data-hello]").first(), `${d.name}: the mascot has said hello`).toBeAttached({ timeout: 15_000 });
      // Smooth scrolling is on everywhere.
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), `${d.name}: smooth scrolling`).toBe("smooth");
      // The cursor accent is for a mouse only: shown with one, absent without.
      const ring = await page.evaluate(() => getComputedStyle(document.querySelector(".cursor-ring")!).display);
      expect(ring !== "none", `${d.name}: cursor accent ${d.mouse ? "shown" : "hidden"}`).toBe(d.mouse);
      // The Journey follows the scroll: partway states exist, for the fade and for the line, and it plays backwards exactly.
      const down = await sweep(page, "down");
      expect(down[0].p.every((v) => !Number.isNaN(v)), `${d.name}: the scroll writes the Journey's numbers`).toBe(true);
      expect(partial(down, "p"), `${d.name}: milestones fade in part way`).toBe(true);
      expect(partial(down, "f"), `${d.name}: the line fills part way`).toBe(true);
      const up = await sweep(page, "up");
      down.forEach((row, i) => {
        row.p.forEach((v, k) => expect(up[i].p[k], `${d.name}: milestone ${k + 1} at ${row.y}px, going back up`).toBeCloseTo(v, 1));
        row.f.forEach((v, k) => expect(up[i].f[k], `${d.name}: line ${k + 1} at ${row.y}px, going back up`).toBeCloseTo(v, 1));
      });
    } finally {
      await context.close();
    }
  }
  // The same loops, by name, on every device.
  for (const s of seen) expect(s.loops, `${s.name} runs the same hero animations as ${seen[0].name}`).toEqual(seen[0].loops);
});

test("with reduced motion, every device gets the same calm version: no loops, but the Journey still follows the scroll", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  for (const d of DEVICES) {
    const { context, page } = await openHome(browser, baseURL, d, { reducedMotion: "reduce" });
    try {
      await page.waitForTimeout(800);
      expect(await heroLoops(page), `${d.name}: nothing loops`).toEqual([]);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), `${d.name}: scrolling is instant`).toBe("auto");
      expect(await page.evaluate(() => getComputedStyle(document.querySelector(".cursor-ring")!).display), `${d.name}: no cursor accent`).toBe("none");
      const rows = await sweep(page, "down");
      expect(partial(rows, "p"), `${d.name}: milestones still fade in with the scroll`).toBe(true);
      expect(partial(rows, "f"), `${d.name}: the line still fills with the scroll`).toBe(true);
      const moved = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".j-year, .j-part")].filter((e) => {
        const s = getComputedStyle(e);
        return (s.translate !== "none" && s.translate !== "0px" && s.translate !== "0px 0px") || (s.scale !== "none" && s.scale !== "1");
      }).length);
      expect(moved, `${d.name}: nothing slides or grows`).toBe(0);
    } finally {
      await context.close();
    }
  }
});
