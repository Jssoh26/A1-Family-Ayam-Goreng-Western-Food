import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAGGER_MAX_MS, STAGGER_MS, centreDelta, clamp, easeOutCubic, lerp, parallaxShift, staggerDelay, viewportOffset } from "@/lib/motion";
import { activeMilestone, milestoneState, railProgress, scrollTargetFor, segmentFill } from "@/lib/journey-scroll";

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
  // Four milestones whose headings sit at these viewport positions.
  const at = (offset: number) => [200, 700, 1300, 1700].map((y) => y + offset);

  it("the first milestone is active before any is reached", () => {
    expect(activeMilestone(at(0), 100)).toBe(0);
    expect(activeMilestone([], 100)).toBe(0);
  });
  it("advances in order as the mark passes each heading", () => {
    // Moving the page up (scrolling down) moves headings to smaller y.
    const seen: number[] = [];
    for (let scrolled = 0; scrolled <= 1800; scrolled += 100) seen.push(activeMilestone(at(-scrolled), 300));
    expect(seen).toEqual([...seen].sort((a, b) => a - b)); // never goes backwards while scrolling down
    expect(new Set(seen)).toEqual(new Set([0, 1, 2, 3]));
  });
  it("goes back when scrolling back up (not one-directional)", () => {
    expect(activeMilestone(at(-1500), 300)).toBe(3);
    expect(activeMilestone(at(-1000), 300)).toBe(2);
    expect(activeMilestone(at(-500), 300)).toBe(1);
    expect(activeMilestone(at(0), 300)).toBe(0);
  });
  it("a heading exactly on the mark counts as reached", () => {
    expect(activeMilestone([100, 300, 500], 300)).toBe(1);
  });
  it("handles uneven gaps and tied positions", () => {
    expect(activeMilestone([0, 10, 10, 5000], 10)).toBe(2);
    expect(activeMilestone([0, 10, 10, 5000], 4999)).toBe(2);
    expect(activeMilestone([0, 10, 10, 5000], 5000)).toBe(3);
  });

  it("railProgress is 0 before the first, 1 after the last and reaches each node exactly when it is reached", () => {
    const a = [200, 700, 1300, 1700];
    expect(railProgress(a, 100)).toBe(0);
    expect(railProgress(a, 200)).toBe(0);
    expect(railProgress(a, 700)).toBeCloseTo(1 / 3);
    expect(railProgress(a, 1300)).toBeCloseTo(2 / 3);
    expect(railProgress(a, 1700)).toBe(1);
    expect(railProgress(a, 9999)).toBe(1);
  });
  it("railProgress is continuous and never decreases while the mark moves down the page", () => {
    const a = [200, 700, 1300, 1700];
    let last = -1;
    for (let m = 0; m <= 2000; m += 10) {
      const p = railProgress(a, m);
      expect(p).toBeGreaterThanOrEqual(last);
      expect(p - Math.max(last, 0)).toBeLessThan(0.05); // no jumps
      last = p;
    }
  });
  it("railProgress copes with one or no milestones and equal positions", () => {
    expect(railProgress([], 5)).toBe(0);
    expect(railProgress([100], 50)).toBe(0);
    expect(railProgress([100], 100)).toBe(1);
    expect(railProgress([100, 100, 300], 150)).toBeGreaterThan(0.5);
  });
  it("segmentFill fills the gaps one after another and in step with the rail", () => {
    // Four milestones = three segments. Progress 0.5 is halfway between the 2nd and 3rd milestone.
    expect([0, 1, 2].map((i) => segmentFill(0.5, i, 4))).toEqual([1, 0.5, 0]);
    expect([0, 1, 2].map((i) => segmentFill(0, i, 4))).toEqual([0, 0, 0]);
    expect([0, 1, 2].map((i) => segmentFill(1, i, 4))).toEqual([1, 1, 1]);
    expect(segmentFill(0.5, 0, 1)).toBe(0); // a single milestone has no segment to fill
    // The tip of the fill is where the reading line is: pick a mark between milestones 2 and 3 of an uneven page.
    const anchors = [200, 700, 1300, 1700];
    const mark = 1000;
    const p = railProgress(anchors, mark);
    const tip = anchors[1] + segmentFill(p, 1, 4) * (anchors[2] - anchors[1]);
    expect(tip).toBeCloseTo(mark);
  });
  it("milestoneState labels past, active and upcoming", () => {
    expect([0, 1, 2, 3].map((i) => milestoneState(i, 2))).toEqual(["past", "past", "active", "upcoming"]);
  });
  it("scrollTargetFor lands the milestone below the header and stays inside the page", () => {
    expect(scrollTargetFor(2000, 220, 5000)).toBe(1780);
    expect(scrollTargetFor(100, 220, 5000)).toBe(0);
    expect(scrollTargetFor(9000, 220, 5000)).toBe(5000);
    // The place we scroll to must count as "reached" for any sensible mark line (the mark is further down than `above`).
    const above = 220, mark = 400;
    expect(activeMilestone([2000 - scrollTargetFor(2000, above, 5000)], mark)).toBe(0);
    expect(2000 - scrollTargetFor(2000, above, 5000)).toBeLessThanOrEqual(mark);
  });
});
