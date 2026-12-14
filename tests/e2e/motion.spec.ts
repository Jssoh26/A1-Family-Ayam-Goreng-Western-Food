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
      // Navigation years match the milestones one for one. (Waits: the page streams in behind its loading spinner,
      // so for a moment after `load` the links are in the document but not yet shown.)
      await expect(page.getByRole("navigation", { name: /journey timeline/i }).getByRole("link")).toHaveCount(text.length);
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

  test("opening an address that ends in a #section lands on it, below the header", async ({ page }) => {
    // The jump used to fail about half the time: the page streams in behind a loading spinner and the browser's one attempt
    // came while the section was still hidden. Repeated, because the failure depended on timing.
    for (let i = 0; i < 5; i++) {
      await page.goto("/#journey");
      await expect
        .poll(() => page.evaluate(() => { const top = document.getElementById("journey")!.getBoundingClientRect().top; return top >= 71 && top <= 200; }), { timeout: 8000, message: `attempt ${i + 1}: the section is just below the header` })
        .toBe(true);
    }
  });

  test("a section jump lands below the header, not under it", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#journey")).toBeVisible(); // the page has streamed in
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

/* ---------------------------------------------------------------------------------------------------------------
 * Safeguards: what the motion must never do (the rules are written up in docs/MOTION.md).
 * --------------------------------------------------------------------------------------------------------------- */

type Counter = { __frames: number };

/** The infinite CSS animations running right now, and whether their element is on (or just beside) the screen. */
const runningLoops = (page: Page) =>
  page.evaluate(() => {
    const margin = 160; // the observers that pause loops look a little beyond the screen, so allow for that
    return document.getAnimations().flatMap((a) => {
      const effect = a.effect as KeyframeEffect | null;
      const target = effect?.target;
      if (!effect || !target || effect.getTiming().iterations !== Infinity || a.playState !== "running") return [];
      const r = target.getBoundingClientRect();
      const near = r.bottom > -margin && r.top < window.innerHeight + margin && r.right > -margin && r.left < window.innerWidth + margin;
      return [{ name: (a as CSSAnimation).animationName, near }];
    });
  });

test.describe("Safeguards", () => {
  test("looping decoration only runs while it is on screen", async ({ page }) => {
    for (const path of ["/", "/contact", "/our-story"]) {
      await page.goto(path);
      await page.locator("html.js-reveal").waitFor({ state: "attached" }); // the page has woken up
      const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      for (const part of [0, 0.25, 0.5, 0.75, 1]) {
        await jumpTo(page, Math.round(max * part));
        await page.waitForTimeout(450); // let the observers that start and stop the loops report
        const loops = await runningLoops(page);
        expect(loops.filter((l) => !l.near), `${path} at ${part * 100}% of the page`).toEqual([]);
        // Not vacuous: the home page's hero really does loop while you are looking at it.
        if (path === "/" && part === 0) expect(loops.length).toBeGreaterThan(0);
      }
    }
  });

  test("nothing keeps scheduling animation frames while the page is still", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Counter;
      w.__frames = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => { w.__frames++; return raf(cb); };
    });
    for (const path of ["/", "/menu", "/our-story"]) {
      await page.goto(path);
      await page.locator("html.js-reveal").waitFor({ state: "attached" });
      await page.waitForTimeout(2500); // the entrance choreography has finished
      await page.evaluate(() => { (window as unknown as Counter).__frames = 0; });
      await page.waitForTimeout(1500);
      // A loop would be about 90 frames in 1.5s; a stray frame or two is not a loop.
      expect(await page.evaluate(() => (window as unknown as Counter).__frames), path).toBeLessThanOrEqual(3);
    }
  });

  test("the hero headline is on screen without a fade, and decoration never covers the buttons", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const h1 = page.locator("#hero h1");
    await expect(h1).toBeVisible();
    expect(await h1.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    const fades = await h1.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => "opacity" in k)).length);
    expect(fades).toBe(0);
    await expect(page.locator("#hero a.hero-cta").first()).toBeVisible();
    // Decoration ignores the pointer: the topmost thing at the middle of each hero button is the button itself.
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("#hero a.hero-cta")].filter((a) => {
        const r = a.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !top || !a.contains(top);
      }).length);
    expect(covered).toBe(0);
  });

  test("contact details and the form are there at once, not waiting for an entrance", async ({ page }) => {
    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    const name = page.locator("#c-name");
    await name.fill("A. Visitor"); // waits until the field is shown and enabled, then types
    await expect(name).toHaveValue("A. Visitor");
    const details = page.locator("main [data-s]").first();
    await expect(details).toBeVisible();
    expect(await details.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });

  test("on a slow phone the first screen of a page that streams in appears whole, not fading in", async ({ browser }) => {
    test.setTimeout(120_000);
    // Pages stream in behind a loading spinner, so their first screen can be revealed AFTER the script that arms the fades has
    // run. Before the fix, on a throttled phone those blocks were still fading in 160 ms after they appeared in most loads (Menu: 12 of
    // 14), which would have made contact details and the form wait for an entrance. One lucky load proves nothing, so repeat it.
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    await context.addInitScript(() => {
      type Seen = { later: number | null };
      const w = window as unknown as { __first: Seen | null };
      w.__first = null;
      const t0 = performance.now();
      const minOpacity = (els: Element[]) => Math.min(...els.map((e) => Number(getComputedStyle(e).opacity)));
      const tick = () => {
        const els = [...document.querySelectorAll("main .reveal, main [data-s]")].filter((e) => {
          const r = e.getBoundingClientRect();
          return !e.closest("[hidden]") && r.height > 0 && r.top < innerHeight * 0.9 && r.bottom > 0;
        });
        if (els.length) {
          const seen: Seen = { later: null };
          w.__first = seen;
          setTimeout(() => { seen.later = minOpacity(els); }, 160); // 160 ms after the first screen appeared
          return;
        }
        if (performance.now() - t0 < 8000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const stillFading: string[] = [];
    for (const path of ["/contact", "/menu"]) {
      for (let i = 0; i < 6; i++) {
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await page.goto(path, { waitUntil: "load" });
        type Probe = { __first: { later: number | null } | null };
        await page.waitForFunction(() => (window as unknown as Probe).__first?.later != null, null, { timeout: 20_000 });
        const later = await page.evaluate(() => (window as unknown as Probe).__first!.later!);
        if (later < 0.99) stillFading.push(`${path} load ${i + 1}: opacity ${later.toFixed(2)} after 160 ms`);
        await page.close();
      }
    }
    await context.close();
    expect(stillFading).toEqual([]);
  });

  test("blocks further down wait out of sight and are revealed as they are scrolled to", async ({ page }) => {
    await page.goto("/our-story");
    await page.locator("html.js-reveal").waitFor({ state: "attached" });
    // Tag the first plain block that starts well below the first screen. (The page streams in, so wait until it is shown.)
    await expect.poll(() => page.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>('main .reveal:not([data-reveal="stagger"]):not([data-reveal="mask"])')]
        .find((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().top > window.innerHeight * 1.3);
      el?.setAttribute("data-test-block", "");
      return Boolean(el);
    })).toBe(true);
    const block = page.locator("[data-test-block]");
    await expect(block).toHaveClass(/is-armed/); // it is waiting out of sight...
    await expect(block).toHaveCSS("opacity", "0");
    await block.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(block).toHaveClass(/is-visible/); // ...and is revealed once it is scrolled to
    await expect(block).toHaveCSS("opacity", "1");
  });

  test("switching the menu category brings the new cards in instead of swapping them silently", async ({ page }) => {
    await page.goto("/menu");
    await page.locator("html.js-reveal").waitFor({ state: "attached" });
    await expect(page.getByRole("tab").nth(1)).toBeVisible();
    await page.waitForTimeout(2500); // past the moment the page "arrives", when everything on screen is simply shown
    await page.evaluate(() => {
      const w = window as unknown as { __low: number };
      w.__low = 1;
      const tick = () => {
        for (const li of document.querySelectorAll<HTMLElement>("main ul > li.reveal")) {
          const r = li.getBoundingClientRect();
          if (r.height > 0 && r.top < window.innerHeight && r.bottom > 0) w.__low = Math.min(w.__low, Number(getComputedStyle(li).opacity));
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.getByRole("tab").nth(1).click(); // the first real category
    await expect.poll(() => page.evaluate(() => (window as unknown as { __low: number }).__low), { timeout: 4000 }).toBeLessThan(0.9);
    // ...and everything on screen ends fully shown.
    await expect.poll(() => page.evaluate(() =>
      Math.min(...[...document.querySelectorAll<HTMLElement>("main ul > li.reveal")]
        .filter((li) => { const r = li.getBoundingClientRect(); return r.height > 0 && r.top < window.innerHeight && r.bottom > 0; })
        .map((li) => Number(getComputedStyle(li).opacity))))).toBe(1);
  });

  test("on a desktop the cursor accent follows the mouse and the real cursor is never hidden", async ({ page }) => {
    await page.goto("/");
    await page.locator("html.js-reveal").waitFor({ state: "attached" });
    await page.mouse.move(500, 400);
    await page.mouse.move(540, 420, { steps: 4 });
    await expect(page.locator(".cursor-ring")).toHaveCSS("opacity", "1");
    const hidden = await page.evaluate(() => [...document.querySelectorAll("*")].filter((e) => getComputedStyle(e).cursor === "none").length);
    expect(hidden).toBe(0);
  });

  test("the menu button's bars glide into a cross instead of jumping", async ({ page }) => {
    await page.goto("/");
    const button = page.locator('button[aria-controls="site-menu"]');
    await expect(button).toBeVisible();
    await page.evaluate(() => {
      const w = window as unknown as { __bar: number[] };
      w.__bar = [];
      const bar = document.querySelector('button[aria-controls="site-menu"] span span') as HTMLElement;
      const tick = () => { w.__bar.push(parseFloat(getComputedStyle(bar).translate.split(" ")[1] ?? "0")); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.waitForTimeout(600); // the 300 ms morph has finished
    const samples = await page.evaluate(() => (window as unknown as { __bar: number[] }).__bar);
    expect(samples[0]).toBe(0); // it started at its resting place
    expect(samples.some((v) => v > 0.2 && v < 5.8), "a frame part-way between resting place and the middle").toBe(true);
    expect(samples.at(-1)).toBeCloseTo(6, 0); // and ended in the middle, 6px lower
  });

  test("with JavaScript off the reveal styling never hides anything", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/our-story");
    const state = await page.evaluate(() => ({
      armed: document.documentElement.classList.contains("js-reveal"),
      faded: [...document.querySelectorAll<HTMLElement>(".reveal, [data-s], [data-deco]")].filter((e) => getComputedStyle(e).opacity !== "1").length,
    }));
    await context.close();
    expect(state).toEqual({ armed: false, faded: 0 });
  });
});

test.describe("Touch phones", () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
  test("no cursor accent and no parallax: the page simply scrolls", async ({ page }) => {
    await page.goto("/");
    await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
    const accent = await page.evaluate(() => ({ ring: getComputedStyle(document.querySelector(".cursor-ring")!).display, dot: getComputedStyle(document.querySelector(".cursor-dot")!).display }));
    expect(accent).toEqual({ ring: "none", dot: "none" });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 500) {
      await jumpTo(page, y);
      await page.waitForTimeout(30);
    }
    const moved = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-parallax]")].filter((e) => e.style.transform !== "").length);
    expect(moved).toBe(0);
  });
});

test.describe("Reduced motion (home page)", () => {
  test.use({ reducedMotion: "reduce" });
  test("no loops run, nothing is hidden or offset, and there is no cursor accent", async ({ page }) => {
    await page.goto("/");
    await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 700) {
      await jumpTo(page, y);
      await page.waitForTimeout(30);
    }
    expect(await runningLoops(page)).toEqual([]);
    const state = await page.evaluate(() => ({
      hidden: [...document.querySelectorAll<HTMLElement>(".reveal, [data-s], [data-deco]")].filter((e) => getComputedStyle(e).opacity !== "1").length,
      offset: [...document.querySelectorAll<HTMLElement>("[data-parallax]")].filter((e) => e.style.transform !== "").length,
      cursor: getComputedStyle(document.querySelector(".cursor-ring")!).display,
    }));
    expect(state).toEqual({ hidden: 0, offset: 0, cursor: "none" });
  });
});

test.describe("Journey timeline: keyboard, languages, tablets and landscape phones", () => {
  test("the years can be used from the keyboard", async ({ page }) => {
    const t = await openTimeline(page, "/our-story");
    expect(t.length).toBeGreaterThanOrEqual(3);
    const link = page.getByRole("navigation", { name: /journey timeline/i }).getByRole("link").nth(2);
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await settled(page);
    await expect.poll(() => states(page)).toEqual(expected(t.length, 2));
  });

  for (const lang of ["zh", "ms", "ta"]) {
    test(`${lang}: the timeline fits a 320px screen and follows the scroll`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      const t = await openTimeline(page, `/${lang}/our-story`);
      for (let i = 0; i < t.length; i++) {
        await jumpTo(page, t[i] - 220);
        await expect.poll(() => states(page)).toEqual(expected(t.length, i));
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  for (const size of [{ width: 768, height: 1024 }, { width: 1024, height: 768 }]) {
    test(`${size.width}×${size.height}: the big year never overlaps the marker or the text`, async ({ page }) => {
      await page.setViewportSize(size);
      await openTimeline(page, "/our-story");
      const overlaps = await page.evaluate(() => {
        const hit = (a: DOMRect, b: DOMRect) => a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return [...document.querySelectorAll<HTMLElement>(".j-step")].flatMap((li, i) => {
          const num = li.querySelector(".j-bignum")?.getBoundingClientRect();
          const mark = li.querySelector(".j-mark")?.getBoundingClientRect();
          const body = li.querySelector(".j-content")?.getBoundingClientRect();
          if (!num) return [];
          return [mark && hit(num, mark) ? `year ${i} overlaps its marker` : "", body && hit(num, body) ? `year ${i} overlaps its text` : ""].filter(Boolean);
        });
      });
      expect(overlaps).toEqual([]);
    });
  }

  test.describe("a phone held sideways", () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    test("a clicked year lands below the sticky bars and nothing scrolls sideways", async ({ page }) => {
      const t = await openTimeline(page, "/our-story");
      await page.getByRole("navigation", { name: /journey timeline/i }).getByRole("link").nth(1).click();
      await settled(page);
      await expect.poll(() => states(page)).toEqual(expected(t.length, 1));
      const bar = await page.locator(".j-aside").boundingBox();
      const title = await page.locator(".j-step").nth(1).locator(".j-title").boundingBox();
      expect(title!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  });
});
