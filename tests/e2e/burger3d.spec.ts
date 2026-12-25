import { expect, test, type Page } from "@playwright/test";

/**
 * The hero burger in 3D (HeroBurger.tsx, burger3d/). What a visitor must get: the drawing first, then the same burger as a real object
 * that opens on scroll, looks towards the mouse and turns when it hops; and the drawing, untouched, whenever 3D is not wanted (motion
 * off) or not possible (no graphics, data saver, context lost). Real browser, production build, real pixels.
 */

/** Lets the test read the canvas at any time (normally the picture is thrown away once it is on screen). Set before the page loads. */
const KEEP_PIXELS = () => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
    return real.call(this, type, type === "webgl2" ? { ...options, preserveDrawingBuffer: true } : options);
  } as typeof real;
};
/** Notes when each script was asked for, so that the test can see that the 3D code came late, or not at all. */
const is3D = (body: string) => body.includes("WebGLRenderer");

interface Look { opaque: number; top: number; bottom: number; left: number; right: number; colours: Record<string, number>; print: string }
/** What is on the canvas: how much is painted, where it begins and ends (as parts of the canvas), and how many points have each colour of the drawing. */
const look = (page: Page) =>
  page.evaluate((): Look | null => {
    const canvas = document.querySelector<HTMLCanvasElement>(".kb-3d canvas");
    if (!canvas?.width) return null;
    const flat = document.createElement("canvas");
    [flat.width, flat.height] = [canvas.width, canvas.height];
    const g = flat.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(canvas, 0, 0);
    const { data } = g.getImageData(0, 0, flat.width, flat.height);
    const names: Record<string, [number, number, number]> = { bun: [0xee, 0xa7, 0x4a], cheese: [0xff, 0xcc, 0x33], lettuce: [0x5f, 0xbf, 0x47], tomato: [0xe8, 0x47, 0x3a], patty: [0x8f, 0x4a, 0x25] };
    const colours = Object.fromEntries(Object.keys(names).map((n) => [n, 0]));
    let [opaque, top, bottom, left, right, print] = [0, flat.height, 0, flat.width, 0, 0];
    for (let y = 0; y < flat.height; y++) for (let x = 0; x < flat.width; x++) {
      const i = (y * flat.width + x) * 4;
      if (data[i + 3] < 128) continue;
      opaque++;
      top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
      print = (print * 31 + data[i] * 7 + data[i + 1] * 3 + data[i + 2]) % 2147483647;
      for (const [n, c] of Object.entries(names)) if (Math.abs(data[i] - c[0]) + Math.abs(data[i + 1] - c[1]) + Math.abs(data[i + 2] - c[2]) < 6) colours[n]++;
    }
    return { opaque: opaque / (flat.width * flat.height), top: top / flat.height, bottom: bottom / flat.height, left: left / flat.width, right: right / flat.width, colours, print: String(print) };
  });
/** Graphics programs: how many were made, and what was asked about one that was not done yet. */
type Programs = { made: number; askedTooEarly: string[] };
const height = (l: Look | null) => (l ? l.bottom - l.top : 0);
const has3D = (page: Page) => page.locator(".hero-stage .kb-box[data-3d] canvas");
/** The picture has stopped changing: the greeting is over (or the last movement has run out). */
async function resting(page: Page): Promise<Look> {
  let last = await look(page), same = 0;
  await expect.poll(async () => {
    await page.waitForTimeout(250); // `poll` asks the first time at once, and two looks within one frame are always the same
    const now = await look(page);
    same = now?.print === last?.print ? same + 1 : 0;
    last = now;
    return same;
  }, { intervals: [10], timeout: 12_000, message: "the burger comes to rest" }).toBeGreaterThanOrEqual(2);
  return last!;
}
/** It has taken over and said hello: it opens, closes and turns once, 0.3 s after the first frame, for 1.9 s (BurgerScene.tsx). */
async function greeted(page: Page) {
  await expect(has3D(page), "the burger takes over in 3D").toBeAttached({ timeout: 15_000 });
  await page.waitForTimeout(2400);
}
async function openWith3D(page: Page) {
  await page.addInitScript(KEEP_PIXELS);
  await page.goto("/");
  await greeted(page);
}

test.describe("3D hero burger", () => {
  for (const [name, options] of [["laptop", { viewport: { width: 1280, height: 800 } }], ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]] as const) {
    test.describe(name, () => {
      test.use(options);

      test("the drawing comes first; then the same burger, in the same colours and place, really is drawn in 3D", async ({ page }) => {
        const scripts: { at: number; url: string; three: boolean }[] = [];
        const reading: Promise<void>[] = [];
        page.on("response", (r) => {
          if (r.request().resourceType() !== "script") return;
          const at = Date.now();
          reading.push(r.text().then((t) => { scripts.push({ at, url: r.url(), three: is3D(t) }); }, () => {}));
        });
        await page.addInitScript(KEEP_PIXELS);
        await page.goto("/"); // resolves at the load event
        const loaded = Date.now();
        await expect(page.locator(".hero-stage .kb")).toBeVisible();
        expect(await page.locator(".kb-3d").count(), "nothing 3D while the page is still arriving").toBe(0);
        await greeted(page);
        await Promise.all(reading);
        const three = scripts.filter((s) => s.three);
        expect(three.length, "the 3D code is one separate download").toBe(1);
        expect(three[0].at, "and it is asked for only after the page has loaded").toBeGreaterThanOrEqual(loaded);
        expect(new URL(three[0].url).origin, "from this site").toBe(new URL(page.url()).origin);

        const l = await resting(page);
        expect(l.opaque).toBeGreaterThan(0.2);
        expect(l.opaque).toBeLessThan(0.7);
        for (const [colour, points] of Object.entries(l.colours)) expect(points, `${colour} can be seen`).toBeGreaterThan(40);
        for (const [side, at] of [["top", l.top], ["left", l.left], ["right", 1 - l.right], ["bottom", 1 - l.bottom]] as const) expect(at, `not cut off at the ${side}`).toBeGreaterThan(0);

        const place = await page.evaluate(() => {
          const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
          const [drawing, canvas] = [r(".hero-stage .kb"), r(".kb-3d canvas")];
          return {
            sideways: Math.abs(drawing.left + drawing.width / 2 - canvas.left - canvas.width / 2),
            upDown: Math.abs(drawing.top + drawing.height / 2 - canvas.top - canvas.height / 2),
            drawingHidden: getComputedStyle(document.querySelector(".hero-stage .kb")!).visibility,
            hiddenFromReaders: Boolean(document.querySelector(".kb-3d")!.closest('[aria-hidden="true"]')),
            pointer: getComputedStyle(document.querySelector(".kb-3d canvas")!).pointerEvents,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(place.sideways, "exactly where the drawing was").toBeLessThan(1.5);
        expect(place.upDown).toBeLessThan(1.5);
        expect({ ...place, sideways: 0, upDown: 0 }).toEqual({ sideways: 0, upDown: 0, drawingHidden: "hidden", hiddenFromReaders: true, pointer: "none", overflow: 0 });
      });

      test("it comes apart as the page is scrolled, and closes again on the way back", async ({ page }) => {
        await openWith3D(page);
        const closed = await resting(page);
        await page.evaluate(() => window.scrollTo({ top: 130, behavior: "instant" }));
        await expect.poll(async () => height(await look(page)), { message: "taller: the layers are apart" }).toBeGreaterThan(height(closed) * 1.25);
        const open = await resting(page);
        expect(open.top, "even fully open nothing is cut off").toBeGreaterThan(0);
        expect(open.bottom).toBeLessThan(1);
        expect(open.colours.tomato, "the slices can be seen now").toBeGreaterThan(closed.colours.tomato);
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await expect.poll(async () => Math.abs(height(await look(page)) - height(closed)), { message: "closed again" }).toBeLessThan(0.02);
      });
    });
  }

  test("it looks towards the mouse, and away again when the mouse leaves the hero", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openWith3D(page);
    const before = await resting(page);
    await page.mouse.move(1270, 760, { steps: 3 });
    await expect.poll(async () => (await look(page))?.print).not.toBe(before.print);
    const lowRight = await resting(page);
    expect(lowRight.bottom - lowRight.top, "looking down on it: more of the round top shows").toBeGreaterThan(height(before) + 0.005);
    await page.mouse.move(20, 100, { steps: 3 });
    await expect.poll(async () => (await look(page))?.print).not.toBe(lowRight.print);
    const highLeft = await resting(page);
    expect(height(highLeft), "looking up at it: flatter").toBeLessThan(height(before));
  });

  test("it makes a quarter turn when it hops, and asks for no frames in between", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __at: number[] };
      w.__at = [];
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => { w.__at.push(performance.now()); return raf(cb); };
    });
    await openWith3D(page);
    const before = await resting(page);
    await page.evaluate(() => { (window as unknown as { __at: number[] }).__at = []; });
    const from = await page.evaluate(() => performance.now());
    await expect.poll(async () => (await look(page))?.print, { timeout: 15_000, message: "the next hop turns it" }).not.toBe(before.print);
    await resting(page);
    await page.waitForTimeout(5400); // one whole bounce
    const { times, to } = await page.evaluate(() => ({ times: (window as unknown as { __at: number[] }).__at, to: performance.now() }));
    const busy = new Set(times.map((t) => Math.floor(t / 100))).size / ((to - from) / 100); // part of the time in which any frame was asked for
    expect(busy, "it moves for about a second in every five, and rests the rest of the time").toBeLessThan(0.45);
    expect(busy).toBeGreaterThan(0);
  });

  test("its graphics programs are made in the background: the page never waits for one", async ({ page }) => {
    // Plays a browser that needs 400 ms for each program and can tell when it is done (the test browser cannot tell). Asking for anything
    // else about a program that is not done yet is what makes a page stand still.
    await page.addInitScript(() => {
      const notes: Programs = { made: 0, askedTooEarly: [] };
      (window as unknown as { __programs: Programs }).__programs = notes;
      const gl = WebGL2RenderingContext.prototype;
      const { linkProgram, getProgramParameter, getProgramInfoLog, useProgram } = gl;
      const getExtension = gl.getExtension as (name: string) => unknown;
      const IS_DONE = 0x91b1; // COMPLETION_STATUS_KHR
      const ordered = new Map<WebGLProgram | null, number>();
      const done = (p: WebGLProgram | null) => performance.now() - (ordered.get(p) ?? -Infinity) > 400;
      const early = (what: string, p: WebGLProgram | null) => { if (!done(p)) notes.askedTooEarly.push(what); };
      gl.getExtension = function (this: WebGL2RenderingContext, name: string) { return name === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR: IS_DONE } : getExtension.call(this, name); } as typeof gl.getExtension;
      gl.linkProgram = function (p) { notes.made++; ordered.set(p, performance.now()); linkProgram.call(this, p); };
      gl.getProgramParameter = function (p, what) { if (what === IS_DONE) return done(p); early("its result", p); return getProgramParameter.call(this, p, what); };
      gl.getProgramInfoLog = function (p) { early("its messages", p); return getProgramInfoLog.call(this, p); };
      gl.useProgram = function (p) { early("to use it", p); useProgram.call(this, p); };
    });
    const said: string[] = [];
    page.on("console", (m) => { if (m.text().startsWith("THREE.")) said.push(m.text()); });
    await page.goto("/");
    await expect(has3D(page), "the burger still takes over in 3D").toBeAttached({ timeout: 15_000 });
    const programs = await page.evaluate(() => (window as unknown as { __programs: Programs }).__programs);
    expect(programs.made).toBeGreaterThan(0);
    expect(programs.askedTooEarly).toEqual([]);
    expect(said, "nothing for the visitor's console").toEqual([]);
  });

  test("nothing is drawn once it has left the screen", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __drawn: number };
      w.__drawn = 0;
      const gl = WebGL2RenderingContext.prototype, clear = gl.clear; // once a frame
      gl.clear = function (what) { w.__drawn++; clear.call(this, what); };
    });
    await openWith3D(page);
    await resting(page);
    const drawn = () => page.evaluate(() => (window as unknown as { __drawn: number }).__drawn);
    const before = await drawn();
    await page.evaluate(() => window.scrollTo({ top: 120, behavior: "instant" }));
    await expect.poll(drawn, { message: "it comes apart in sight" }).toBeGreaterThan(before + 3);
    await page.evaluate(() => window.scrollTo({ top: 3000, behavior: "instant" })); // it is still on its way to being fully open
    await page.waitForTimeout(150);
    const gone = await drawn();
    await page.waitForTimeout(900);
    expect(await drawn(), "no work for something nobody can see").toBe(gone);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(drawn, { message: "it is drawn again when it comes back" }).toBeGreaterThan(gone);
  });

  test("the footer switch takes it away and brings it back", async ({ page }) => {
    await openWith3D(page);
    const flip = page.locator("#site-footer [role=switch]");
    await flip.click();
    await expect(page.locator(".kb-3d")).toHaveCount(0);
    await expect(page.locator(".hero-stage .kb")).toHaveCSS("visibility", "visible");
    await flip.click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(has3D(page)).toBeAttached({ timeout: 15_000 });
  });

  test("when the browser takes the graphics away, the drawing comes back", async ({ page }) => {
    await openWith3D(page);
    await page.evaluate(() => { document.querySelector<HTMLCanvasElement>(".kb-3d canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext(); });
    await expect(page.locator(".kb-3d")).toHaveCount(0);
    await expect(page.locator(".hero-stage .kb")).toHaveCSS("visibility", "visible");
  });
});

test.describe("No 3D, and nothing of it downloaded", () => {
  const without = async (page: Page) => {
    let three = false;
    const reading: Promise<void>[] = [];
    page.on("response", (r) => { if (r.request().resourceType() === "script") reading.push(r.text().then((t) => { three ||= is3D(t); }, () => {})); });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.locator(".hero-stage .kb").waitFor({ state: "visible" });
    await page.waitForTimeout(5500); // well past the moment it would have taken over
    await Promise.all(reading);
    expect(three, "no 3D code").toBe(false);
    expect(await page.locator(".kb-3d").count()).toBe(0);
    await expect(page.locator(".hero-stage .kb")).toHaveCSS("visibility", "visible");
    expect(errors).toEqual([]);
  };

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("for a visitor whose device asks for less motion", async ({ page }) => without(page));
  });
  test("for a visitor who switched it off before", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("a1_motion", "off"));
    await without(page);
  });
  test("on a device without WebGL 2", async ({ page }) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type === "webgl2" ? null : (real as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof real;
    });
    await without(page);
  });
  test("for a visitor who saves data", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }));
    await without(page);
  });
});
