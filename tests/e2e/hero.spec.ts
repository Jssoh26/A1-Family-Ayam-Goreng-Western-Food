import { expect, test, type Page } from "@playwright/test";

/**
 * The home-page hero: the simple mascot with a burger that builds itself and a sizzling pan beside it.
 * What must hold: the pictures really load, the food really moves when the page arrives (also when you come back to the home page
 * from another page), nothing glitters or glows, nothing covers the buttons, nothing shifts or scrolls sideways at any screen size,
 * and visitors who prefer reduced motion get the finished picture, standing still. Real browser, production build.
 */

/** Records, on every frame while it is on screen, how the top bun of the burger looks. It starts to move only when the page is shown. */
const WATCH = () => {
  const w = window as unknown as { __bun: { t: number; o: number; y: number }[] };
  w.__bun = [];
  const tick = () => {
    const el = document.querySelector<SVGGElement>(".hero-stage .kb-layer:last-child");
    if (el && el.getClientRects().length > 0) {
      const cs = getComputedStyle(el);
      w.__bun.push({ t: performance.now(), o: Number(cs.opacity), y: cs.transform === "none" ? 0 : new DOMMatrixReadOnly(cs.transform).m42 });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const bun = (page: Page) => page.evaluate(() => (window as unknown as { __bun: { t: number; o: number; y: number }[] }).__bun);

async function openHome(page: Page, width: number, height = 800) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await page.locator("#hero h1").waitFor({ state: "visible" });
  await page.locator(".hero-stage img").first().waitFor({ state: "attached" });
}

/** Waits until every one-time entrance animation in the hero has finished (loops never finish and are ignored). */
const settled = (page: Page) =>
  page.waitForFunction(() =>
    document.getAnimations().every((a) => {
      const e = a.effect as KeyframeEffect | null;
      return !e || !e.target?.closest?.("#hero") || e.getTiming().iterations === Infinity || a.playState === "finished";
    }),
  );

/** Waits until all six burger layers have finished dropping, then two more frames so the sampler has seen the final position. */
const landed = async (page: Page) => {
  await page.waitForFunction(
    () => {
      const a = document.getAnimations().filter((x) => (x as CSSAnimation).animationName === "kb-drop");
      return a.length === 6 && a.every((x) => x.playState === "finished");
    },
    undefined,
    { timeout: 8000 },
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};

const WIDTHS = [320, 360, 390, 430, 600, 767, 768, 820, 1024, 1180, 1366, 1920];

test.describe("Hero pictures", () => {
  for (const width of [390, 1440]) {
    test(`${width}px: the mascot is a real, loaded picture, with a description and nothing around it`, async ({ page }) => {
      await openHome(page, width);
      const img = page.locator(".hero-stage img").first();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), { message: "the mascot has loaded" }).toBeGreaterThan(250);
      const facts = await img.evaluate((el: HTMLImageElement) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          src: el.currentSrc, alt: el.alt, w: r.width, h: r.height, natW: el.naturalWidth, natH: el.naturalHeight,
          shadow: cs.boxShadow, radius: cs.borderTopLeftRadius, filter: cs.filter, outline: cs.outlineStyle, border: cs.borderTopWidth,
        };
      });
      expect(decodeURIComponent(facts.src)).toContain("a1-family-mascot-serving");
      expect(facts.alt.length).toBeGreaterThan(20);
      expect(facts.alt).toMatch(/chef/i);
      // Original proportions: 910 x 1000, never stretched.
      expect(facts.w / facts.h).toBeCloseTo(0.91, 1);
      expect(facts.natW / facts.natH).toBeCloseTo(0.91, 1);
      expect(facts.w).toBeGreaterThan(width < 500 ? 240 : 360); // clearly visible
      // No frame, ring, shadow or filter on the picture.
      expect([facts.shadow, facts.radius, facts.filter, facts.outline, facts.border]).toEqual(["none", "0px", "none", "none", "0px"]);
    });

    test(`${width}px: every picture in the hero has loaded, and nothing glitters or glows`, async ({ page }) => {
      await openHome(page, width);
      await page.waitForTimeout(800);
      const report = await page.evaluate(() => {
        const hero = document.querySelector("#hero")!;
        const imgs = [...hero.querySelectorAll("img")].map((i) => ({ complete: i.complete, w: i.naturalWidth }));
        const filtered = [...hero.querySelectorAll<HTMLElement>("*")].filter((el) => {
          const cs = getComputedStyle(el);
          return cs.filter !== "none" || cs.boxShadow !== "none" || cs.textShadow !== "none" || cs.backdropFilter !== "none";
        }).map((el) => el.tagName + "." + String(el.className).slice(0, 40));
        return { imgs, filtered, twinkle: hero.querySelectorAll('[class*="twinkle"], [class*="sparkle"], [class*="blur"]').length };
      });
      expect(report.imgs.length).toBeGreaterThan(0);
      for (const i of report.imgs) expect(i.complete && i.w > 0).toBe(true);
      expect(report.twinkle, "no sparkles, no blurred glows").toBe(0);
      // Only the CTA buttons may carry a shadow; the mascot and the food carry none.
      expect(report.filtered.filter((f) => !/hero-cta|btn/.test(f))).toEqual([]);
    });
  }

  test("the drawn food is hidden from assistive technology, cannot be focused or clicked, and is not mistaken for a photograph", async ({ page }) => {
    await openHome(page, 1280);
    const food = await page.evaluate(() => {
      const props = document.querySelector<HTMLElement>(".hero-stage .kb")!.closest("[aria-hidden]")!;
      return {
        hidden: props.getAttribute("aria-hidden"),
        pointer: getComputedStyle(props).pointerEvents,
        focusable: document.querySelectorAll(".hero-stage a, .hero-stage button, .hero-stage [tabindex], .hero-stage input").length,
        rasters: document.querySelectorAll(".hero-stage .kb image, .hero-stage .kp image, .hero-stage .kb img, .hero-stage .kp img").length,
        svgs: document.querySelectorAll(".hero-stage svg").length,
      };
    });
    expect(food).toEqual({ hidden: "true", pointer: "none", focusable: 0, rasters: 0, svgs: 2 });
  });
});

test.describe("Hero layout", () => {
  for (const width of WIDTHS) {
    test(`${width}px: the picture fits the screen, keeps its proportions, sits in the right place and covers nothing`, async ({ page }) => {
      await openHome(page, width);
      await settled(page); // the pan slides in from below and the title settles: measure the finished picture
      const m = await page.evaluate(() => {
        const rect = (sel: string) => { const r = document.querySelector(sel)!.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
        const stage = rect(".hero-stage");
        const h1 = rect("#hero h1");
        const burger = rect(".hero-stage .kb");
        const pan = rect(".hero-stage .kp");
        const buttons = [...document.querySelectorAll<HTMLElement>("#hero a.hero-cta")].map((a) => {
          a.scrollIntoView({ block: "center", behavior: "instant" }); // on the smallest phones the buttons start below the first screen
          const r = a.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { covered: !top || !a.contains(top), h: r.height };
        });
        // Both may reach out of the picture a little on the left (the burger since 25 Dec 2026, when it became larger), never elsewhere.
        const inside = (a: { l: number; r: number; t: number; b: number }, s: typeof a & { w: number }) => a.l >= s.l - Math.max(12, s.w * 0.075) && a.r <= s.r + 1 && a.t >= s.t - 1 && a.b <= s.b + 1;
        return {
          stage, h1, burger, buttons, burgerInside: inside(burger, stage), panInside: inside(pan, stage),
          overflow: document.documentElement.scrollWidth - window.innerWidth, vw: window.innerWidth,
        };
      });
      expect(m.overflow, "no sideways scrolling").toBeLessThanOrEqual(0);
      expect(m.stage.l, "inside the screen on the left").toBeGreaterThanOrEqual(0);
      expect(m.stage.r, "inside the screen on the right").toBeLessThanOrEqual(m.vw + 0.5);
      expect(m.stage.w / m.stage.h, "fixed proportions").toBeCloseTo(100 / 108, 2);
      expect(m.stage.w, "big enough to see").toBeGreaterThan(240);
      expect(m.burgerInside && m.panInside, "the food stays inside its picture").toBe(true);
      expect(m.burger.l, "the burger is whole, even on the smallest phone").toBeGreaterThanOrEqual(0);
      if (width >= 768) expect(m.burger.l, "and keeps clear of the headline").toBeGreaterThanOrEqual(m.h1.r);
      if (width < 768) expect(m.stage.b, "on narrow screens the picture comes first").toBeLessThanOrEqual(m.h1.t);
      else expect(m.stage.l, "on wider screens the picture is beside the text").toBeGreaterThanOrEqual(m.h1.r - 1);
      for (const b of m.buttons) { expect(b.covered, "nothing covers the buttons").toBe(false); expect(b.h).toBeGreaterThanOrEqual(44); }
    });
  }

  test("on a wide, short screen the picture is trimmed to fit the first screen", async ({ page }) => {
    await openHome(page, 1366, 700);
    const r = await page.evaluate(() => document.querySelector(".hero-stage")!.getBoundingClientRect().bottom);
    expect(r).toBeLessThanOrEqual(700);
  });
});

test.describe("Hero motion", () => {
  test("the burger builds itself as the page arrives, and builds again when you come back to the home page", async ({ page }) => {
    await page.addInitScript(WATCH);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.locator("#hero h1").waitFor({ state: "visible" });
    // Six layers, each a real animation that ends with the layer in place.
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName === "kb-drop").length)).toBe(6);
    await landed(page);
    let s = await bun(page);
    expect(s[0].o, "the top bun starts out of sight").toBeLessThan(0.2);
    expect(s[0].y, "and above its place").toBeLessThan(-20);
    expect(s.at(-1)!.y, "and ends exactly in its place").toBe(0);
    expect(s.filter((p) => p.o > 0.05 && p.o < 0.95).length, "it visibly moves in between, not a jump").toBeGreaterThanOrEqual(3);
    // The same when the home page is opened from another page (it streams in behind the loading spinner each time).
    await page.locator('header a[href="/menu"]').first().click();
    // Wait for the Menu page itself: until it has opened, the home page's own heading is still on screen and would pass for it,
    // and pressing the logo then would keep the visitor on the home page, whose burger is already built, instead of coming back to it.
    await page.waitForURL((u) => u.pathname === "/menu");
    await page.locator("main h1").first().waitFor({ state: "visible" });
    await page.evaluate(() => { (window as unknown as { __bun: unknown[] }).__bun.length = 0; });
    await page.locator('header a[href="/"]').first().click();
    await page.locator("#hero h1").waitFor({ state: "visible" });
    await landed(page);
    s = await bun(page);
    expect(s[0].o).toBeLessThan(0.2);
    expect(s.filter((p) => p.o > 0.05 && p.o < 0.95).length).toBeGreaterThanOrEqual(3);
  });

  test("the flames, steam and chicken toss run while the hero is in view, and not when it is out of view", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.locator("#hero h1").waitFor({ state: "visible" });
    const loops = () => page.evaluate(() => document.getAnimations().filter((a) => {
      const e = a.effect as KeyframeEffect | null;
      return e?.getTiming().iterations === Infinity && e.target?.closest(".hero-stage") && a.playState === "running";
    }).map((a) => (a as CSSAnimation).animationName));
    await expect.poll(async () => new Set(await loops()), { timeout: 8000 }).toEqual(new Set(["kp-flicker", "kp-steam", "kp-jolt", "kp-toss", "kb-bounce", "float-y"])); // float-y: the mascot's own gentle float
    // A tossed piece really travels: sample its position.
    const ys = new Set<number>();
    for (let i = 0; i < 40; i++) {
      ys.add(await page.evaluate(() => Math.round(document.querySelector(".hero-stage .kp-toss")!.getBoundingClientRect().top)));
      await page.waitForTimeout(150);
    }
    expect(Math.max(...ys) - Math.min(...ys), "the chicken is tossed up and caught").toBeGreaterThan(20);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect.poll(async () => (await loops()).length, { timeout: 4000 }).toBe(0);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("shows the finished burger and the pan, standing still", async ({ page }) => {
      await openHome(page, 1280);
      await settled(page);
      const r = await page.evaluate(() => {
        const still = (t: string) => t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)"; // no movement, or the do-nothing matrix
        const layers = [...document.querySelectorAll<SVGGElement>(".hero-stage .kb-layer")].map((l) => { const cs = getComputedStyle(l); return { o: cs.opacity, still: still(cs.transform) }; });
        const pan = getComputedStyle(document.querySelector(".kitchen-pan")!);
        const mascot = getComputedStyle(document.querySelector(".hero-mascot")!);
        const loops = document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.getTiming().iterations === Infinity && a.playState === "running").length;
        return { layers, pan: [pan.opacity, still(pan.transform)], mascot: [mascot.opacity, still(mascot.transform)], loops };
      });
      expect(r.layers).toHaveLength(6);
      for (const l of r.layers) expect(l).toEqual({ o: "1", still: true });
      expect(r.pan).toEqual(["1", true]);
      expect(r.mascot).toEqual(["1", true]);
      expect(r.loops, "nothing loops").toBe(0);
    });
  });
});

test.describe("Hero loading", () => {
  for (const [name, width, height] of [["phone", 390, 844], ["desktop", 1440, 900]] as const) {
    test(`${name}: nothing shifts while the hero loads and animates`, async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __cls: number };
        w.__cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.setViewportSize({ width, height });
      await page.goto("/");
      await page.locator("#hero h1").waitFor({ state: "visible" });
      await page.waitForTimeout(3500); // the burger has finished building, the loops are running
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
    });
  }
});
