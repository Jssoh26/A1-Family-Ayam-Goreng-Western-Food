import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * "Motion & 3D": one setting for every animation on the public site, on by default, switched off in the footer.
 * The rule (src/lib/motion-pref.ts): the visitor's own choice wins; without one, the device's "reduce motion" setting decides.
 */
const KEY = "a1_motion";
const toggle = (page: Page) => page.locator("footer").getByRole("switch", { name: "Motion & 3D" });
const attribute = (page: Page) => page.evaluate(() => document.documentElement.dataset.motion);
/** Names of the endless animations that are running right now. */
const loops = (page: Page) => page.evaluate(() =>
  [...new Set(document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).map((a) => (a as CSSAnimation).animationName))].sort());
const smooth = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);

/** Notes `data-motion` at the very first animation frame, i.e. before anything has been painted. */
const recordFirstFrame = (context: BrowserContext) => context.addInitScript(() => {
  requestAnimationFrame(() => { (window as unknown as { __first?: string }).__first = document.documentElement.dataset.motion; });
});

for (const device of ["no-preference", "reduce"] as const) {
  for (const stored of [null, "on", "off"] as const) {
    const calm = stored ? stored === "off" : device === "reduce";
    test(`device "${device}", saved choice ${stored ?? "none"}: motion is ${calm ? "off" : "on"} from the first frame, everywhere`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, reducedMotion: device, viewport: { width: 1366, height: 768 } });
      await recordFirstFrame(context);
      if (stored) await context.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, stored]);
      const page = await context.newPage();
      const problems: string[] = [];
      page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
      page.on("pageerror", (e) => problems.push(e.message));
      await page.goto("/");
      await expect(page.locator("#hero-title")).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __first?: string }).__first), "decided before the first paint").toBe(calm ? "off" : "on");
      expect(await smooth(page)).toBe(calm ? "auto" : "smooth");
      if (calm) {
        await page.waitForTimeout(400);
        expect(await loops(page), "nothing loops").toEqual([]);
      } else {
        await expect.poll(async () => (await loops(page)).length, { message: "the hero is alive" }).toBeGreaterThan(2);
      }
      await expect(toggle(page)).toHaveAttribute("aria-checked", String(!calm));
      // Only somebody whose device switched motion off, without having chosen it here, is told why the site is still.
      await expect(page.locator("footer").getByText("Off because your device asks for less motion.")).toHaveCount(device === "reduce" && !stored ? 1 : 0);
      expect(problems, "no console errors (for example a blocked script)").toEqual([]);
      await context.close();
    });
  }
}

test.describe("using the switch", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("turns everything off and on at once, without a reload, and the page keeps its place", async ({ page }) => {
    // The question about statistics is answered already: it arrives with the first scroll, and the footer then makes room for it.
    await page.addInitScript(() => localStorage.setItem("a1_analytics_consent", "denied"));
    await page.goto("/");
    await expect.poll(async () => (await loops(page)).length).toBeGreaterThan(2);
    await toggle(page).scrollIntoViewIfNeeded();
    // The page glides there, and what arrives late on the way may make it longer: note the place once it has been the same for half a second.
    let y = -1;
    await expect.poll(async () => { const before = y; y = await page.evaluate(() => window.scrollY); return y === before; }, { intervals: [500] }).toBe(true);
    await toggle(page).click();
    expect(await attribute(page)).toBe("off");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    expect(await smooth(page)).toBe("auto");
    expect(await page.evaluate(() => window.scrollY), "nothing jumped").toBe(y);
    // Nothing that was still waiting to be revealed stays hidden.
    // (Polled: an entrance that was already under way is allowed to finish, which takes less than a second.)
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".reveal")].filter((e) => +getComputedStyle(e).opacity < 1).length), { timeout: 2000 }).toBe(0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(400);
    expect(await loops(page), "the hero is still").toEqual([]);

    await toggle(page).scrollIntoViewIfNeeded();
    await toggle(page).click();
    expect(await attribute(page)).toBe("on");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(async () => (await loops(page)).length, { message: "the hero is alive again" }).toBeGreaterThan(2);
  });

  test("the choice is remembered: after a reload, on another page and in another language", async ({ page }) => {
    await page.goto("/");
    await toggle(page).click();
    await page.reload();
    expect(await attribute(page)).toBe("off");
    await page.locator("footer").getByRole("link", { name: "Our Story" }).click();
    await page.waitForURL("**/our-story");
    expect(await attribute(page)).toBe("off");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await page.locator("footer").getByRole("link", { name: "Bahasa Melayu" }).click();
    await page.waitForURL("**/ms/our-story");
    expect(await attribute(page)).toBe("off");
    const malay = page.locator("footer").getByRole("switch", { name: "Animasi & 3D" });
    await expect(malay).toHaveAttribute("aria-checked", "false");
    await page.goto("/ms/menu");
    expect(await attribute(page)).toBe("off");
  });

  test("another open tab follows", async ({ context }) => {
    const [a, b] = [await context.newPage(), await context.newPage()];
    await a.goto("/");
    await b.goto("/menu");
    await toggle(a).click();
    await expect(toggle(b)).toHaveAttribute("aria-checked", "false");
    expect(await attribute(b)).toBe("off");
    await toggle(b).click();
    await expect(toggle(a)).toHaveAttribute("aria-checked", "true");
  });

  test("works with the keyboard and says what it is", async ({ page }) => {
    await page.goto("/contact");
    await toggle(page).focus();
    await page.keyboard.press("Space");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Enter");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    expect(await toggle(page).evaluate((b) => b === document.activeElement), "focus stays on the switch").toBe(true);
  });

  test("a visitor whose device asks for less motion can still turn it on, and the explanation goes away", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const why = page.locator("footer").getByText("Off because your device asks for less motion.");
    await expect(why).toBeVisible();
    await expect(toggle(page)).toHaveAccessibleDescription("Off because your device asks for less motion.");
    await toggle(page).click();
    await expect(why).toHaveCount(0);
    expect(await attribute(page)).toBe("on");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(async () => (await loops(page)).length, { message: "the hero runs although the device asks for less" }).toBeGreaterThan(2);
    await page.reload();
    expect(await attribute(page)).toBe("on");
  });

  test("without a choice, changing the device's setting while the page is open is followed at once", async ({ page }) => {
    await page.goto("/");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY), "following the device is not saved as a choice").toBeNull();
  });

  test("still works for this visit when the browser refuses to store anything", async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => { throw new Error("storage is full"); };
    });
    await page.goto("/");
    await toggle(page).click();
    expect(await attribute(page)).toBe("off");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await toggle(page).click();
    expect(await attribute(page)).toBe("on");
  });
});

test("without JavaScript the switch is not shown, and the device's own setting decides", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, reducedMotion: "reduce", viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(".motion-switch")).toBeHidden();
  expect(await page.locator("html").evaluate((h) => getComputedStyle(h).scrollBehavior)).toBe("auto");
  await context.close();
});

test("the admin follows the same setting, although the switch itself is only in the site's footer", async ({ page }) => {
  const duration = () => page.getByRole("button", { name: /sign in/i }).evaluate((b) => parseFloat(getComputedStyle(b).transitionDuration));
  await page.goto("/admin/login");
  await expect(page.locator(".motion-switch")).toHaveCount(0);
  expect(await attribute(page)).toBe("on");
  expect(await duration()).toBeGreaterThan(0.05);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  expect(await attribute(page)).toBe("off");
  expect(await duration()).toBeLessThan(0.001);
  await page.evaluate((k) => localStorage.setItem(k, "on"), KEY);
  await page.reload();
  expect(await attribute(page)).toBe("on");
});

for (const [width, height] of [[390, 844], [1366, 768]] as const) {
  test(`the analytics notice never covers the end of the footer (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/contact");
    await expect(page.locator("main h1")).toBeVisible(); // the page itself, not its loading outline, which is shorter
    const notice = page.getByRole("dialog", { name: "Analytics consent" });
    await expect(notice).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    const lastLine = page.locator("#site-footer dl");
    await expect.poll(async () => (await lastLine.boundingBox())!.y + (await lastLine.boundingBox())!.height).toBeLessThanOrEqual((await notice.boundingBox())!.y);
    const before = await page.evaluate(() => document.documentElement.scrollHeight);
    await notice.getByRole("button", { name: "No thanks" }).click();
    await expect(notice).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight), "the extra room goes away with the notice").toBeLessThan(before - 60);
  });
}

for (const [width, height, touch] of [[320, 640, true], [390, 844, true], [768, 1024, true], [1024, 768, false], [1440, 900, false], [1920, 1080, false]] as const) {
  test(`the footer at ${width}px: the switch and "back to top" sit side by side, inside the page, and nothing overlaps`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, hasTouch: touch, isMobile: width < 768 });
    const page = await context.newPage();
    for (const path of ["/contact", "/ta/contact", "/ms/contact"]) {
      await page.goto(path);
      const box = await page.evaluate(() => {
        const rect = (e: Element) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top + scrollY, bottom: r.bottom + scrollY, w: r.width, h: r.height }; };
        const footer = document.getElementById("site-footer")!;
        const button = footer.querySelector(".motion-switch button")!, top = footer.querySelector('a[href="#top"]')!, legal = footer.querySelector("dl")!.parentElement!;
        return { button: rect(button), top: rect(top), legal: rect(legal), page: document.documentElement.clientWidth, wide: document.documentElement.scrollWidth };
      });
      expect(box.wide, `${path}: no sideways scroll`).toBeLessThanOrEqual(box.page);
      expect(box.button.left).toBeGreaterThanOrEqual(0);
      expect(box.top.right, `${path}: inside the page`).toBeLessThanOrEqual(box.page);
      expect(box.top.left, `${path}: beside the switch, not over it`).toBeGreaterThanOrEqual(box.button.right + 12);
      expect(Math.abs(box.top.top - box.button.top), `${path}: on the same line`).toBeLessThanOrEqual(2);
      if (touch) for (const b of [box.button, box.top]) expect(b.h, `${path}: a thumb can hit it`).toBeGreaterThanOrEqual(44);
      if (width >= 768) expect(box.legal.right, `${path}: the legal line keeps clear of the switch`).toBeLessThanOrEqual(box.button.left - 12);
      else expect(box.legal.top, `${path}: the legal line is below`).toBeGreaterThanOrEqual(box.button.bottom);
    }
    await context.close();
  });
}

test('"Back to top" goes to the very top', async ({ page }) => {
  await page.goto("/our-story");
  const link = page.locator("footer").getByRole("link", { name: "Back to top" });
  await link.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await link.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
