import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAGGER_MAX_MS, STAGGER_MS, centreDelta, clamp, easeOutCubic, lerp, parallaxShift, staggerDelay, viewportOffset } from "@/lib/motion";
import { APPEAR, HEAD, appear, drift, gapFills, headLine, smoothstep } from "@/lib/journey-scroll";

const css = readFileSync("src/app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`${name}:\\s*([0-9.]+)ms`))?.[1];

describe("motion tokens", () => {
  it("TypeScript and CSS use the same stagger values", () => {
    expect(Number(token("--stagger"))).toBe(STAGGER_MS);
    expect(Number(token("--stagger-max"))).toBe(STAGGER_MAX_MS);
  });
  it("durations are defined once, in order", () => {
    const [fast, base, slow, reveal] = ["--dur-fast", "--dur-base", "--dur-slow", "--dur-reveal"].map((n) => Number(token(n)));
    expect(fast).toBeGreaterThan(0);
    expect(fast).toBeLessThan(base);
    expect(base).toBeLessThan(slow);
    expect(slow).toBeLessThanOrEqual(reveal);
    // Nothing on the site should take longer than a second to arrive.
    expect(reveal).toBeLessThanOrEqual(1000);
  });
});

describe("staggerDelay", () => {
  it("steps by the stagger gap and starts at zero", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(STAGGER_MS);
    expect(staggerDelay(3)).toBe(3 * STAGGER_MS);
  });
  it("never makes a late item wait longer than the cap", () => {
    expect(staggerDelay(100)).toBe(STAGGER_MAX_MS);
    expect(staggerDelay(100, { max: 200 })).toBe(200);
  });
  it("wraps per row when given columns, so a long grid reveals row by row", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => staggerDelay(i, { cols: 3 }))).toEqual([0, 70, 140, 0, 70, 140, 0]);
  });
  it("ignores nonsense input", () => {
    expect(staggerDelay(-4)).toBe(0);
    expect(staggerDelay(2.9)).toBe(2 * STAGGER_MS);
    expect(staggerDelay(5, { cols: 0 })).toBe(5 * STAGGER_MS);
  });
});

describe("small helpers", () => {
  it("clamp, lerp and easing", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5); // decelerating: further along than linear at the halfway point
    expect(easeOutCubic(2)).toBe(1);
  });
  it("viewportOffset is 0 when centred and ±1 at the edges", () => {
    expect(viewportOffset({ top: 400, height: 200 }, 1000)).toBeCloseTo(0);
    expect(viewportOffset({ top: 1000, height: 200 }, 1000)).toBe(1);
    expect(viewportOffset({ top: -400, height: 200 }, 1000)).toBe(-1);
    expect(viewportOffset({ top: 0, height: 0 }, 0)).toBe(0);
  });
  it("centreDelta is positive below the middle of the viewport and negative above", () => {
    expect(centreDelta({ top: 400, height: 200 }, 1000)).toBe(0);
    expect(centreDelta({ top: 700, height: 200 }, 1000)).toBe(300);
    expect(centreDelta({ top: 0, height: 200 }, 1000)).toBe(-400);
  });
  it("parallaxShift is zero when centred, opposes the scroll for positive speed and never exceeds max", () => {
    expect(parallaxShift(0, 0.1, 40)).toBeCloseTo(0);
    expect(parallaxShift(200, 0.1, 40)).toBe(-20);
    expect(parallaxShift(-200, 0.1, 40)).toBe(20);
    expect(parallaxShift(5000, 0.1, 40)).toBe(-40);
    expect(parallaxShift(-5000, 0.1, 40)).toBe(40);
    expect(parallaxShift(200, -0.1, 40)).toBe(20); // negative speed: moves with the page
    expect(parallaxShift(200, 0.1, -40)).toBe(-20); // a negative max is read as its size
  });
});

describe("journey timeline scroll maths", () => {
  const H = 900; // a screen 900px tall: the tip of the line is at HEAD * H, a milestone starts to appear at APPEAR * H

  it("smoothstep eases in and out and stays inside 0 … 1", () => {
    expect(smoothstep(-5)).toBe(0);
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(9)).toBe(1);
    expect(smoothstep(0.1)).toBeLessThan(0.1); // slow start
    expect(smoothstep(0.9)).toBeGreaterThan(0.9); // soft landing
  });
  it("headLine is the tip of the line, a little below the middle of the screen", () => {
    expect(headLine(H)).toBeCloseTo(HEAD * H);
    expect(HEAD).toBeGreaterThan(0.5);
    expect(HEAD).toBeLessThan(APPEAR);
    expect(headLine(-10)).toBe(0);
  });
  it("a milestone has not appeared while its marker is at or below the bottom of its range, and has fully arrived at the tip of the line", () => {
    expect(appear(H * 2, H)).toBe(0);
    expect(appear(APPEAR * H, H)).toBe(0);
    expect(appear(HEAD * H, H)).toBe(1);
    expect(appear(0, H)).toBe(1); // already passed
    expect(appear(-500, H)).toBe(1);
  });
  it("it is fully arrived before the marker reaches the middle of the screen, so text is never dim while it is being read", () => {
    expect(appear(0.5 * H, H)).toBe(1);
    expect(appear(0.62 * H, H)).toBe(1);
    expect(appear(0.7 * H, H)).toBeGreaterThan(0);
    expect(appear(0.7 * H, H)).toBeLessThan(1);
  });
  it("appear never decreases as a marker moves up the screen, and has no jumps", () => {
    let last = -1;
    for (let y = 1.2 * H; y >= -100; y -= 5) {
      const v = appear(y, H);
      expect(v).toBeGreaterThanOrEqual(last);
      if (last >= 0) expect(v - last).toBeLessThan(0.05);
      last = v;
    }
  });
  it("is a pure function of position: the same place gives the same answer going down or coming back up (reversible)", () => {
    const down = [900, 800, 700, 600, 500].map((y) => appear(y, H));
    const up = [500, 600, 700, 800, 900].map((y) => appear(y, H)).reverse();
    expect(up).toEqual(down);
  });
  it("copes with a screen of no height", () => {
    expect(appear(10, 0)).toBe(0);
    expect(appear(0, 0)).toBe(1);
    expect(drift(10, 0)).toBe(0);
  });

  it("drift is 0 on the tip of the line, positive below it, negative above it, and never more than a screen away", () => {
    expect(drift(headLine(H), H)).toBeCloseTo(0);
    expect(drift(headLine(H) + 90, H)).toBeCloseTo(0.1);
    expect(drift(headLine(H) - 90, H)).toBeCloseTo(-0.1);
    expect(drift(99999, H)).toBe(1);
    expect(drift(-99999, H)).toBe(-1);
  });

  // Four markers and the end of the line, as viewport positions.
  const anchors = [200, 700, 1300, 1700, 2400];
  it("gapFills: one value per stretch of line, empty before the tip reaches it and full after it has passed", () => {
    expect(gapFills(anchors, 100)).toEqual([0, 0, 0, 0]);
    expect(gapFills(anchors, 700)).toEqual([1, 0, 0, 0]);
    expect(gapFills(anchors, 1000)).toEqual([1, 0.5, 0, 0]);
    expect(gapFills(anchors, 5000)).toEqual([1, 1, 1, 1]);
  });
  it("gapFills puts the tip of the fill exactly on the tip of the line, wherever it is", () => {
    for (const head of [250, 700, 950, 1300, 1500, 2000, 2399]) {
      const fills = gapFills(anchors, head);
      const reached = fills.reduce((y, f, i) => y + f * (anchors[i + 1] - anchors[i]), anchors[0]);
      expect(reached, `head ${head}`).toBeCloseTo(Math.max(head, anchors[0]));
    }
  });
  it("gapFills never decreases as the tip moves down the page", () => {
    let last = [0, 0, 0, 0];
    for (let head = 0; head <= 2600; head += 25) {
      const now = gapFills(anchors, head);
      now.forEach((f, i) => expect(f).toBeGreaterThanOrEqual(last[i]));
      last = now;
    }
  });
  it("gapFills copes with no anchors, one anchor and equal anchors", () => {
    expect(gapFills([], 10)).toEqual([]);
    expect(gapFills([100], 10)).toEqual([]);
    expect(gapFills([100, 100], 50)).toEqual([0]);
    expect(gapFills([100, 100], 100)).toEqual([1]);
  });
});

describe("journey timeline stylesheet", () => {
  const rule = (selector: string) => css.match(new RegExp(`${selector.replace(/[.[\]()]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  it("has no sticky stage, pill, rail or checker pattern left over from the earlier design", () => {
    for (const gone of [".j-stage", ".j-pill", ".j-aside", ".j-nav", ".j-panel", ".j-mark", ".j-track"]) expect(css, gone).not.toContain(gone);
  });
  it("defaults to everything arrived and the line full, so nothing is hidden without the script", () => {
    const step = rule(".j-step");
    expect(step).toMatch(/--p:\s*1/);
    expect(step).toMatch(/--d:\s*0/);
    expect(step).toMatch(/--f:\s*1/);
  });
  // "Motion off" is the site's one setting since 25 Dec 2026 (data-motion on <html>, lib/motion-pref.ts); before, this block asked the device directly.
  it("motion off cancels every slide, zoom and drift, but leaves the fades and the line following the scroll", () => {
    const m = css.match(/html\[data-motion="off"\] \{\s*\.j-step \{([^}]*)\}\s*([^{]+)\{([^}]*)\}\s*\}/);
    expect(m, "the motion-off block of the Journey").not.toBeNull();
    const [, step, selectors, declarations] = m!;
    expect(step).toMatch(/--d:\s*0\s*!important/); // the drift stays at 0, even over a value already written by the script
    expect(step).not.toMatch(/--p|--f/); // the two numbers behind the fade and the line are not forced: the script keeps writing them
    for (const sel of [".j-year", ".j-part", ".j-dot::before", ".j-photo img"]) expect(selectors, sel).toContain(sel);
    expect(declarations).toMatch(/translate:\s*none/);
    expect(declarations).toMatch(/scale:\s*none/);
    expect(declarations).not.toMatch(/opacity|transform/); // the fades and the line fill are not switched off here
  });
  it("the script keeps following the scroll with motion off, without the drift", () => {
    const src = readFileSync("src/components/site/JourneyTimeline.tsx", "utf8");
    expect(src).toMatch(/const reduced = calmMotion;/);
    expect(src).not.toMatch(/if \(reduced\.matches\) return;/);
    expect(src).toMatch(/const d = reduced\.matches \? null/);
  });
  it("uses no timers or transitions: every value follows the scroll position", () => {
    const block = css
      .slice(css.lastIndexOf("/* ---", css.indexOf("Our Journey timeline (components/site/JourneyTimeline.tsx)")), css.lastIndexOf("/* ---", css.indexOf("Navigation, menus, buttons and form feedback.")))
      .replace(/\/\*[\s\S]*?\*\//g, ""); // comments may talk about transitions
    expect(block.length).toBeGreaterThan(1000);
    expect(block).not.toMatch(/\btransition\s*:/);
    expect(block).not.toMatch(/\banimation\s*:/);
    expect(block).not.toMatch(/position:\s*sticky/);
  });
});
