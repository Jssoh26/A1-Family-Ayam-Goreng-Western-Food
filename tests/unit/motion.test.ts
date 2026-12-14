import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAGGER_MAX_MS, STAGGER_MS, centreDelta, clamp, easeOutCubic, lerp, parallaxShift, staggerDelay, viewportOffset } from "@/lib/motion";
import { MARK, activeMilestone, landingOffset, landingScroll, milestoneState, railProgress, readingLine, segmentFill } from "@/lib/journey-scroll";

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
  it("readingLine and landingOffset keep a landed milestone clear of the bars and above the line", () => {
    // [height of the sticky bars, height of the screen]: phone, tall phone, tablet, laptop, very tall screen.
    for (const [inset, height] of [[116, 568], [116, 915], [124, 1024], [72, 720], [72, 1366]]) {
      const mark = readingLine(inset, height);
      expect(mark).toBeGreaterThan(inset);
      expect(mark).toBeLessThan(height);
      expect(landingOffset(inset, mark)).toBeGreaterThanOrEqual(inset);
      expect(landingOffset(inset, mark)).toBeLessThan(mark);
    }
    expect(readingLine(100, 600)).toBe(100 + MARK * 500);
  });
});

describe("landing on a milestone (a clicked year or an opened #address)", () => {
  it("puts the milestone just below the sticky bars, and stays inside the page", () => {
    const anchors = [1000, 1700, 2400, 3100]; // plenty of room between them
    expect(landingScroll(anchors, 2, 150, 450, 9000)).toBe(2250); // 2400 - 150
    expect(landingScroll(anchors, 0, 150, 450, 9000)).toBe(850);
    expect(landingScroll(anchors, 3, 150, 450, 9000)).toBe(2950); // the last one has nothing after it
    expect(landingScroll([100], 0, 150, 450, 9000)).toBe(0); // cannot scroll above the top of the page...
    expect(landingScroll(anchors, 3, 150, 450, 2000)).toBe(2000); // ...or past the bottom
    expect(landingScroll(anchors, 7, 150, 450, 9000)).toBe(0); // no such milestone
    expect(landingScroll([], 0, 150, 450, 9000)).toBe(0);
  });

  // A tall screen: the reading line is 330px below where a landed milestone sits, and these milestones are only 260px apart.
  const anchors = [1000, 1260, 1520, 1780];
  const above = 150, mark = 480;

  it("makes the milestone the current one even when the next one is close (short milestones on a tall screen)", () => {
    for (let i = 0; i < anchors.length; i++) {
      const s = landingScroll(anchors, i, above, mark, 9000);
      expect(activeMilestone(anchors.map((a) => a - s), mark), `milestone ${i}`).toBe(i);
    }
  });
  it("is the bug it replaces: landing every milestone `above` px down made the next one current", () => {
    const plain = anchors.map((a, i) => activeMilestone(anchors.map((b) => b - (a - above)), mark) === i);
    expect(plain).toEqual([false, false, false, true]);
  });
  it("leaves a margin on both sides of the line, so a pixel of rounding cannot change the answer", () => {
    for (let i = 0; i < anchors.length - 1; i++) {
      const s = landingScroll(anchors, i, above, mark, 9000);
      expect(anchors[i] - s).toBeLessThanOrEqual(mark - 5);
      expect(anchors[i + 1] - s).toBeGreaterThanOrEqual(mark + 5);
    }
  });
  it("copes with milestones that almost touch", () => {
    const s = landingScroll([1000, 1004, 2000], 0, above, mark, 9000);
    expect(Number.isFinite(s)).toBe(true);
    expect(s).toBe(850); // no way to satisfy both: the plain position
  });

  it("holds for any layout (a few hundred pseudo-random ones)", () => {
    let seed = 12345;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let run = 0; run < 400; run++) {
      const n = 2 + Math.floor(rand() * 5);
      const a = [3000 + Math.floor(rand() * 400)];
      for (let i = 1; i < n; i++) a.push(a[i - 1] + 20 + Math.floor(rand() * 900));
      const top = 90 + Math.floor(rand() * 90);
      const line = top + 30 + Math.floor(rand() * 500);
      const i = Math.floor(rand() * n);
      const s = landingScroll(a, i, top, line, 100000);
      const gap = i < n - 1 ? a[i + 1] - a[i] : Infinity;
      if (gap >= 2 * 6 + 2) expect(activeMilestone(a.map((v) => v - s), line), `run ${run}`).toBe(i);
      expect(a[i] - s).toBeGreaterThanOrEqual(top - 1); // never higher up the screen than asked...
      if (gap >= line - top + 12) expect(Math.abs(a[i] - s - top)).toBeLessThanOrEqual(1); // ...and exactly where asked when there is room
    }
  });
});

describe("milestone height floor in the stylesheet", () => {
  // `.j-step` must be at least as tall as the stretch from the landing position to the reading line, or a milestone that is
  // clicked (or opened by its #address, before any script has run) is not the current one. The CSS cannot import the maths, so check it here.
  const stacked = css.match(/\.j-step:not\(:last-child\)\s*\{\s*min-height:\s*calc\(\s*([0-9.]+)vh\s*-\s*([0-9.]+)rem\s*\)/);
  const wide = css.match(/min-height:\s*max\(\s*min\(\s*58vh,\s*30rem\s*\),\s*calc\(\s*([0-9.]+)vh\s*-\s*([0-9.]+)rem\s*\)\s*\)/);
  const floor = (m: RegExpMatchArray, vh: number) => (Number(m[1]) / 100) * vh - Number(m[2]) * 16;

  it("is there, and uses the script's reading-line fraction", () => {
    expect(stacked, "stacked layout rule").toBeTruthy();
    expect(wide, "wide layout rule").toBeTruthy();
    expect(Number(stacked![1]) / 100).toBe(MARK);
    expect(Number(wide![1]) / 100).toBe(MARK);
  });
  it("covers the stretch from the landing position to the reading line on every screen height (stacked layout)", () => {
    // Sticky bars: header (64) + the year pill (44) + a gap (8) = 116 on phones; tablets have more, which needs less room.
    for (const height of [480, 568, 640, 667, 720, 812, 915, 1024, 1138, 1180, 1194, 1366]) {
      const inset = 116;
      const mark = readingLine(inset, height);
      const stretch = mark - landingOffset(inset, mark);
      expect(floor(stacked!, height), `${height}px tall`).toBeGreaterThanOrEqual(stretch + 6);
    }
  });
  it("covers it in the wide layout too, including very tall screens", () => {
    for (const height of [620, 720, 800, 900, 1080, 1200, 1366, 1440, 2160]) {
      const inset = 72; // only the header: the years sit beside the text, not above it
      const mark = readingLine(inset, height);
      const stretch = mark - landingOffset(inset, mark);
      const have = Math.max(Math.min(0.58 * height, 30 * 16), floor(wide!, height));
      expect(have, `${height}px tall`).toBeGreaterThanOrEqual(stretch + 6);
    }
  });
});
