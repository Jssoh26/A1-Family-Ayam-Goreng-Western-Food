import { expect, test, type Page } from "@playwright/test";

/**
 * Scroll-driven motion on the public site: the "Our Journey" timeline (home page and Our Story page), smooth anchors,
 * reduced motion and horizontal overflow. These run in a real browser against the production build.
 */
const PAGES = [
  { name: "home page", path: "/" },
  { name: "Our Story page", path: "/our-story" },
];

/** Document-y of each milestone's top. */
const tops = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".j-step")].map((li) => li.getBoundingClientRect().top + window.scrollY));
const jumpTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
/** Two animation frames: the shared scroll engine has had its turn after a jump. */
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
/** What the scroll has done to each milestone: how far it has arrived (--p), and how visible its year and its text really are. */
const look = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".j-step")].map((li) => ({
    p: parseFloat(li.style.getPropertyValue("--p") || "1"),
    year: +getComputedStyle(li.querySelector(".j-year")!).opacity,
    text: [...li.querySelectorAll<HTMLElement>(".j-part")].map((e) => +getComputedStyle(e).opacity),
    fill: parseFloat(li.querySelector<HTMLElement>(".j-seg-fill")!.style.getPropertyValue("--f") || "1"),
  })));
/**
 * Scrolls so that milestone `i` sits `fraction` of the way down the screen, and waits for the page to react: until the picture has
 * stopped changing. (Two frames are not always enough: with reduced motion the site turns every transition into a 0.01 ms one, which
 * still takes one frame to land, so a style read in the frame the script wrote it can show the old value. That lag is invisible to
 * a visitor, one frame, but it made this check fail about one run in five.)
 */
async function putAt(page: Page, i: number, fraction: number) {
  const t = await tops(page);
  const vh = page.viewportSize()!.height;
  await jumpTo(page, t[i] - fraction * vh);
  await frames(page);
  let seen = await look(page);
  for (let again = 0; again < 8; again++) {
    await frames(page);
    const next = await look(page);
    if (JSON.stringify(next) === JSON.stringify(seen)) return next;
    seen = next;
  }
  return seen;
}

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
  await page.locator(".j-root").waitFor({ state: "attached" });
  // Wait until the scroll engine has taken its first reading (reduced motion too: it still follows the scroll, only without movement).
  await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
  const t = await tops(page);
  expect(t.length).toBeGreaterThanOrEqual(2);
  return t;
}

for (const p of PAGES) {
  test.describe(`Journey timeline: ${p.name}`, () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("all four milestones are there, in order, each with its big year", async ({ page }) => {
      await page.goto(p.path);
      await expect(page.locator(".j-step").first()).toBeAttached();
      const years = await page.locator(".j-year").allTextContents();
      expect(years).toEqual(["2000", "2012", "2019", "Today"]);
      const titles = await page.locator(".j-title").allTextContents();
      expect(titles).toHaveLength(4);
      expect(titles.every((s) => s.trim().length > 0)).toBe(true);
      // The big year is decoration (the label says the same date); the labels and titles are what assistive technology reads.
      expect(await page.locator(".j-year").evaluateAll((els) => els.every((e) => e.getAttribute("aria-hidden") === "true"))).toBe(true);
      expect((await page.locator(".j-label").allTextContents()).every((s) => s.trim().length > 0)).toBe(true);
    });

    test("is scrubbed by the scroll position: later milestones wait below, and a milestone is fully shown once the line has reached it", async ({ page }) => {
      const t = await openTimeline(page, p.path);
      const n = t.length;
      let seen = await putAt(page, 0, 0.3);
      expect(seen[0].year).toBe(1);
      expect(seen[0].text.every((o) => o === 1)).toBe(true);
      expect(seen[n - 1].p, "the last milestone has not arrived yet").toBeLessThan(0.05);
      expect(seen[n - 1].year).toBeLessThan(0.2);
      for (let i = 1; i < n; i++) {
        seen = await putAt(page, i, 0.3);
        for (let j = 0; j <= i; j++) {
          expect(seen[j].year, `milestone ${j + 1} while reading ${i + 1}: year`).toBe(1);
          expect(seen[j].text.every((o) => o === 1), `milestone ${j + 1} while reading ${i + 1}: text`).toBe(true);
        }
      }
    });

    test("a milestone eases in part by part, and un-arrives when scrolling back up (the same position always looks the same)", async ({ page }) => {
      const t = await openTimeline(page, p.path);
      const last = t.length - 1;
      // Scroll down so the last milestone's marker moves from below the screen to the tip of the line, then back up the same way.
      const fractions = [1.0, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.5];
      const down: number[] = [];
      for (const f of fractions) down.push((await putAt(page, last, f))[last].p);
      const up: number[] = [];
      for (const f of [...fractions].reverse()) up.push((await putAt(page, last, f))[last].p);
      up.reverse();
      expect(down[0]).toBe(0);
      expect(down[down.length - 1]).toBe(1);
      for (let i = 1; i < down.length; i++) expect(down[i], `still arriving at step ${i}`).toBeGreaterThanOrEqual(down[i - 1]);
      expect(down.some((v) => v > 0.05 && v < 0.95), "it passes through partial states (it is not a switch)").toBe(true);
      down.forEach((v, i) => expect(up[i], `the same position looks the same going back up (${fractions[i]})`).toBeCloseTo(v, 2));
      // Half way in, the year is already showing but the text is following behind it.
      const mid = (await putAt(page, last, 0.8))[last];
      expect(mid.year).toBeGreaterThan(0);
      expect(mid.year).toBeLessThan(1);
      expect(mid.text[0]).toBeGreaterThan(mid.text[mid.text.length - 1]);
    });

    test("the gold line fills down to the tip as the reader scrolls, and empties again going back up", async ({ page }) => {
      await openTimeline(page, p.path);
      const a = await putAt(page, 1, 0.3);
      expect(a[0].fill).toBe(1);
      expect(a[1].fill).toBeGreaterThanOrEqual(0);
      expect(a[1].fill).toBeLessThan(1);
      expect(a[a.length - 1].fill).toBe(0);
      const b = await putAt(page, 3, 0.3);
      expect(b.slice(0, 3).map((x) => x.fill)).toEqual([1, 1, 1]);
      const c = await putAt(page, 0, 0.9);
      expect(c.map((x) => x.fill)).toEqual([0, 0, 0, 0]);
    });

    test("has no sticky stage, pill, rail or patterned panel: just the line, the markers, the years and the text", async ({ page }) => {
      await openTimeline(page, p.path);
      for (const gone of [".j-stage", ".j-pill", ".j-aside", ".j-nav", ".j-panel", ".j-badge"]) await expect(page.locator(gone)).toHaveCount(0);
      const odd = await page.evaluate(() => {
        const root = document.querySelector(".j-root")!;
        return [...root.querySelectorAll<HTMLElement>("*")].flatMap((e) => {
          const s = getComputedStyle(e);
          // The only picture allowed is the plain gold gradient inside the line's fill (the browser prints it without its default "to bottom").
          const allowed = e.classList.contains("j-seg-fill") && /^linear-gradient\(/.test(s.backgroundImage);
          return [s.position === "sticky" || s.position === "fixed" ? `${e.className} is ${s.position}` : "", s.backgroundImage !== "none" && !allowed ? `${e.className} has a pattern` : ""].filter(Boolean);
        });
      });
      expect(odd).toEqual([]);
    });

    test("opening a milestone's address lands on it, with its text fully shown and clear of the header", async ({ page }) => {
      await page.goto(`${p.path}#journey-2019`);
      await page.locator(".j-root[data-live]").waitFor({ state: "attached" });
      await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { message: "the page moved to the milestone" }).toBeGreaterThan(100);
      await settled(page);
      await frames(page);
      const title = await page.locator("#journey-2019 .j-title").boundingBox();
      const header = await page.locator("header[data-theme]").boundingBox();
      expect(title!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
      expect(title!.y).toBeLessThan(page.viewportSize()!.height * 0.6);
      const seen = await look(page);
      expect(seen[2].year).toBe(1);
      expect(seen[2].text.every((o) => o === 1)).toBe(true);
    });

    test("scrolling stays natural: nothing is pinned, and the page scrolls by the amount asked", async ({ page }) => {
      await openTimeline(page, p.path);
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.move(640, 400);
      await page.mouse.wheel(0, 300);
      await expect.poll(() => page.evaluate(() => window.scrollY - 0)).toBeCloseTo(before + 300, -1);
    });
  });
}

test.describe("Journey timeline: layout", () => {
  test.use({ reducedMotion: "reduce" }); // so no year is mid-slide when measured
  const geometry = (page: Page) =>
    page.evaluate(() => {
      const root = document.querySelector(".j-root")!.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>(".j-step")].map((li) => {
        const year = li.querySelector(".j-year")!.getBoundingClientRect(), text = li.querySelector(".j-content")!.getBoundingClientRect();
        const dot = li.querySelector(".j-dot")!.getBoundingClientRect(), seg = li.querySelector(".j-seg")!.getBoundingClientRect(), label = li.querySelector(".j-label")!.getBoundingClientRect();
        return { year, text, dot, seg, label, rootMid: root.left + root.width / 2, width: window.innerWidth };
      }).map((g) => ({
        yearLeftOfText: g.year.right <= g.text.left, yearRightOfText: g.year.left >= g.text.right, yearAboveText: g.year.bottom <= g.text.top + 1,
        overlap: g.year.left < g.text.right && g.text.left < g.year.right && g.year.top < g.text.bottom && g.text.top < g.year.bottom,
        markerOffLine: Math.abs(g.dot.left + g.dot.width / 2 - (g.seg.left + g.seg.width / 2)),
        markerOffCentre: Math.abs(g.dot.left + g.dot.width / 2 - g.rootMid),
        markerOffLabel: Math.abs(g.dot.top + g.dot.height / 2 - (g.label.top + g.label.height / 2)),
        inside: g.year.left >= -1 && g.year.right <= g.width + 1 && g.text.left >= -1 && g.text.right <= g.width + 1,
      }));
    });

  for (const size of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }, { width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 844, height: 390 }]) {
    test(`${size.width}×${size.height}: the years alternate sides of a centred line and never touch the text`, async ({ page }) => {
      await page.setViewportSize(size);
      await openTimeline(page, "/our-story");
      const g = await geometry(page);
      g.forEach((row, i) => {
        // Even rows: year on the left, text on the right; odd rows the other way round.
        expect(i % 2 === 0 ? row.yearLeftOfText : row.yearRightOfText, `row ${i + 1} alternates`).toBe(true);
        expect(row.overlap, `row ${i + 1}: year and text apart`).toBe(false);
        expect(row.markerOffLine, `row ${i + 1}: the marker is on the line`).toBeLessThan(1);
        expect(row.markerOffCentre, `row ${i + 1}: the line is in the middle`).toBeLessThan(1);
        expect(row.markerOffLabel, `row ${i + 1}: the marker is level with the date`).toBeLessThan(3);
        expect(row.inside).toBe(true);
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  for (const size of [{ width: 320, height: 568 }, { width: 375, height: 812 }, { width: 430, height: 932 }, { width: 600, height: 900 }]) {
    test(`${size.width}×${size.height}: the year sits above its text, beside a line on the left`, async ({ page }) => {
      await page.setViewportSize(size);
      await openTimeline(page, "/our-story");
      const g = await geometry(page);
      g.forEach((row, i) => {
        expect(row.yearAboveText, `row ${i + 1}: year above the text`).toBe(true);
        expect(row.markerOffLine, `row ${i + 1}: the marker is on the line`).toBeLessThan(1);
        expect(row.inside).toBe(true);
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("Journey timeline: phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  for (const p of PAGES) {
    test(`${p.name}: follows the scroll, fully shows what the reader is on, and does not scroll sideways`, async ({ page }) => {
      const t = await openTimeline(page, p.path);
      for (let i = 0; i < t.length; i++) {
        const seen = await putAt(page, i, 0.3);
        for (let j = 0; j <= i; j++) expect(seen[j].year, `milestone ${j + 1} while reading ${i + 1}`).toBe(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("Reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("scrolling is instant and nothing waits to be revealed", async ({ page }) => {
    await page.goto("/our-story");
    await page.locator(".j-root").waitFor({ state: "attached" });
    const behavior = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(behavior).toBe("auto");
    // Everything that would normally wait to be scrolled into view is already shown.
    const hidden = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".reveal")].filter((e) => getComputedStyle(e).opacity !== "1").length);
    expect(hidden).toBe(0);
  });

  /** How every part of the timeline is placed right now: a part that is never moved or scaled reports "none", which is the same as 0px / 1. */
  const placement = (page: Page) =>
    page.evaluate(() => {
      const neutral = (s: CSSStyleDeclaration) => `${s.translate === "none" ? "0px" : s.translate}|${s.scale === "none" ? "1" : s.scale}`;
      const parts = [...document.querySelectorAll<HTMLElement>(".j-year, .j-part")].map((e) => neutral(getComputedStyle(e)));
      const dots = [...document.querySelectorAll<HTMLElement>(".j-dot")].map((e) => neutral(getComputedStyle(e, "::before")));
      const photos = [...document.querySelectorAll<HTMLElement>(".j-photo img")].map((e) => neutral(getComputedStyle(e)));
      const drift = [...document.querySelectorAll<HTMLElement>(".j-step")].filter((li) => li.style.getPropertyValue("--d") !== "").length;
      return { moved: [...new Set([...parts, ...dots, ...photos])], drift };
    });

  test("the Journey still follows the scroll, but only by fading in and filling the line: nothing slides, zooms or drifts", async ({ page }) => {
    const t = await openTimeline(page, "/our-story");
    const last = t.length - 1;
    // Far below the screen a milestone has not arrived; with its marker at the tip of the line it is fully shown. (It is scrubbed, not simply there.)
    let seen = await putAt(page, last, 1);
    expect(seen[last].p).toBe(0);
    expect(seen[last].year).toBeLessThan(0.2);
    expect(seen[last].fill).toBe(0);
    seen = await putAt(page, last, 0.3);
    expect(seen[last].year).toBe(1);
    expect(seen[last].text.every((o) => o === 1)).toBe(true);
    expect(seen[0].fill, "the line is full behind the reader").toBe(1);
    // Down the page the fill and the fade only ever grow; back up the same way, the same position gives the same picture.
    const fractions = [1.0, 0.9, 0.8, 0.7, 0.62, 0.5, 0.3];
    const down: { p: number; year: number; fill: number }[] = [];
    for (const f of fractions) {
      const m = (await putAt(page, last - 1, f))[last - 1];
      down.push({ p: m.p, year: m.year, fill: m.fill });
      // The whole page, at every step, even half way through a fade: nothing is shifted, scaled or drifting.
      const now = await placement(page);
      expect(now.moved, `nothing moves at ${f}`).toEqual(["0px|1"]);
      expect(now.drift, `no drift is written at ${f}`).toBe(0);
    }
    expect(down.some((m) => m.p > 0.05 && m.p < 0.95), "the fade passes through partial states").toBe(true);
    expect(down.some((m) => m.fill > 0.05 && m.fill < 0.95), "the line passes through partial states").toBe(true);
    for (let i = 1; i < down.length; i++) {
      expect(down[i].p).toBeGreaterThanOrEqual(down[i - 1].p);
      expect(down[i].fill).toBeGreaterThanOrEqual(down[i - 1].fill);
    }
    const up: { p: number; year: number; fill: number }[] = [];
    for (const f of [...fractions].reverse()) {
      const m = (await putAt(page, last - 1, f))[last - 1];
      up.push({ p: m.p, year: m.year, fill: m.fill });
    }
    up.reverse();
    down.forEach((m, i) => {
      expect(up[i].p, `fade at ${fractions[i]}`).toBeCloseTo(m.p, 2);
      expect(up[i].fill, `line at ${fractions[i]}`).toBeCloseTo(m.fill, 2);
    });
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

/** The infinite CSS animations running right now, and whether their element (or the scope that switches it) is on, or just beside, the screen. */
const runningLoops = (page: Page) =>
  page.evaluate(() => {
    const margin = 160; // the observers that pause loops look a little beyond the screen, so allow for that
    const nearScreen = (r: DOMRect) => r.bottom > -margin && r.top < window.innerHeight + margin && r.right > -margin && r.left < window.innerWidth + margin;
    return document.getAnimations().flatMap((a) => {
      const effect = a.effect as KeyframeEffect | null;
      const target = effect?.target;
      if (!effect || !target || effect.getTiming().iterations !== Infinity || a.playState !== "running") return [];
      // A loop is switched on and off by the observer on its LoopScope (a whole block of decoration, such as the hero), so judge it
      // by that as well: a sparkle can sit a few pixels above the screen while the hero it belongs to is still in view, and then it
      // is right for it to keep going.
      const scope = target.closest("[data-loop]");
      const near = nearScreen(target.getBoundingClientRect()) || (scope !== null && nearScreen(scope.getBoundingClientRect()));
      return [{ name: (a as CSSAnimation).animationName, near }];
    });
  });

/**
 * Starts recording, on every frame, the lowest opacity among the menu cards that are on screen (read it with lowestCardOpacity). Call once per test.
 * `line` is how far down the screen counts: 1 is all of it; 0.92 leaves out the last 8 %, where content being scrolled to waits for the next scroll.
 */
const watchCards = (page: Page, line = 1) =>
  page.evaluate((line) => {
    const w = window as unknown as { __low: number };
    w.__low = 1;
    const tick = () => {
      for (const li of document.querySelectorAll<HTMLElement>("main ul > li.reveal")) {
        const r = li.getBoundingClientRect();
        if (r.height > 0 && r.top < window.innerHeight * line && r.bottom > 0) w.__low = Math.min(w.__low, Number(getComputedStyle(li).opacity));
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, line);
const lowestCardOpacity = (page: Page) => page.evaluate(() => (window as unknown as { __low: number }).__low);

test.describe("Safeguards", () => {
  test("looping decoration only runs while it is on screen", async ({ page }) => {
    for (const path of ["/", "/contact", "/our-story"]) {
      await page.goto(path);
      // The page streams in behind a loading spinner: wait until it is shown, and has stopped growing, so that "half way down" really is far from the top.
      await page.locator("main h1").first().waitFor({ state: "visible" });
      let height = -1;
      await expect.poll(async () => {
        const h = await page.evaluate(() => document.documentElement.scrollHeight);
        const same = h === height;
        height = h;
        return same;
      }, { intervals: [300], timeout: 10000, message: `${path} stopped growing` }).toBe(true);
      const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      if (path === "/") expect(max, "the home page is long enough to scroll far from its hero").toBeGreaterThan(2000);
      for (const part of [0, 0.25, 0.5, 0.75, 1]) {
        await jumpTo(page, Math.round(max * part));
        // The observers that start and stop the loops report on the next frame or so: give them a moment, not one fixed instant.
        await expect.poll(async () => (await runningLoops(page)).filter((l) => !l.near), { timeout: 3000, message: `${path} at ${part * 100}% of the page` }).toEqual([]);
        // Not vacuous: the home page's hero really does loop while you are looking at it.
        if (path === "/" && part === 0) await expect.poll(async () => (await runningLoops(page)).length, { message: "the hero loops while it is on screen" }).toBeGreaterThan(0);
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
      if (path === "/") {
        // The hero burger takes over in 3D now and says hello once (burger3d.spec.ts: afterwards it rests between its hops). Let it, and
        // then look at the page below the hero, where nothing at all may be running.
        await page.locator(".kb-box[data-3d]").waitFor({ timeout: 15_000 });
        await page.waitForTimeout(2400);
        await page.evaluate(() => document.querySelector("#heritage")!.scrollIntoView({ block: "start", behavior: "instant" }));
        await page.waitForTimeout(1500);
      }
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

  test("a block that ends up in the last few pixels of the first screen is shown, not held back until the reader scrolls", async ({ page }) => {
    // The scroll observer leaves the bottom 8 % of the screen for later, so on its own it would never show a block that starts there until the
    // reader scrolled (seen on the Reviews page at 1440x900: the footer began 21 px above the bottom edge). A block can land there after it was
    // armed, because the layout above it changed (a picture, a font or an embed arriving, or the page being revealed from behind its loading
    // spinner). Do that on purpose: take a block that is waiting below the screen and move it up so that it starts 4 % of the screen above the bottom edge.
    await page.goto("/our-story");
    await page.locator("html.js-reveal").waitFor({ state: "attached" });
    await expect.poll(() => page.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>('main .reveal.is-armed:not(.is-visible):not([data-reveal="stagger"]):not([data-reveal="mask"])')]
        .find((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().top > window.innerHeight * 1.3);
      el?.setAttribute("data-test-block", "");
      return Boolean(el);
    })).toBe(true);
    const block = page.locator("[data-test-block]");
    await expect(block).toHaveCSS("opacity", "0"); // waiting out of sight, as it should while it is below the screen
    const where = await block.evaluate((el) => {
      const vh = window.innerHeight;
      // A negative margin moves it up. Inside a vertically centred column it moves by less than the margin, so close in on the place.
      for (let margin = 0, i = 0; i < 30; i++) el.style.marginTop = `${(margin += vh * 0.96 - el.getBoundingClientRect().top)}px`;
      const top = el.getBoundingClientRect().top;
      return { top, vh };
    });
    expect(where.top, "the block now starts in the last 8 % of the screen").toBeGreaterThanOrEqual(where.vh * 0.92);
    expect(where.top).toBeLessThan(where.vh);
    await expect(block).toHaveClass(/is-visible/); // shown without the reader having to scroll
    await expect(block).toHaveCSS("opacity", "1");
  });

  test("switching the menu category brings the new cards in instead of swapping them silently", async ({ page }) => {
    await page.goto("/menu");
    await page.locator("html.js-reveal").waitFor({ state: "attached" });
    await expect(page.getByRole("tab").nth(1)).toBeVisible();
    await page.waitForTimeout(2500); // past the moment the page "arrives", when everything on screen is simply shown
    // Pressing a tab also glides the page to the category's heading (see menu-tabs.spec.ts), so a row of cards can end up resting in the
    // last 8 % of the screen. Like any content being scrolled to, it waits there (Reveal.tsx: 8 % of the screen must be covered) and
    // enters with the next scroll, so this test looks at the cards above that line: they must enter, and must end up fully shown.
    await watchCards(page, 0.92);
    await page.getByRole("tab").nth(1).click(); // the first real category
    await expect.poll(() => lowestCardOpacity(page), { timeout: 4000 }).toBeLessThan(0.9);
    // ...and everything above that line ends fully shown.
    await expect.poll(() => page.evaluate(() =>
      Math.min(...[...document.querySelectorAll<HTMLElement>("main ul > li.reveal")]
        .filter((li) => { const r = li.getBoundingClientRect(); return r.height > 0 && r.top < window.innerHeight * 0.92 && r.bottom > 0; })
        .map((li) => Number(getComputedStyle(li).opacity))))).toBe(1);
  });

  test("typing in the menu search shows the results at once, with no entrance", async ({ page }) => {
    await page.goto("/menu");
    await page.locator("html.js-reveal").waitFor({ state: "attached" });
    const search = page.locator("#menu-search");
    await expect(search).toBeVisible();
    await page.waitForTimeout(2500);
    await search.fill("ayam"); // narrows the list...
    await page.waitForTimeout(700);
    await watchCards(page);
    await search.fill(""); // ...and clearing it brings the other dishes back (new cards are mounted)
    await page.waitForTimeout(1500);
    expect(await lowestCardOpacity(page)).toBeGreaterThan(0.99);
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
    await page.locator(".j-root").waitFor({ state: "attached" });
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

test.describe("Journey timeline: other languages", () => {
  for (const lang of ["zh", "ms", "ta"]) {
    test(`${lang}: the timeline fits a 320px screen, follows the scroll and shows what the reader is on`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      const t = await openTimeline(page, `/${lang}/our-story`);
      for (let i = 0; i < t.length; i++) {
        const seen = await putAt(page, i, 0.3);
        for (let j = 0; j <= i; j++) expect(seen[j].year, `milestone ${j + 1} while reading ${i + 1}`).toBe(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
