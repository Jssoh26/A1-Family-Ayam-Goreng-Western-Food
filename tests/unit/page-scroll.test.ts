import { describe, expect, it } from "vitest";
import { SCROLL_GAP, scrollTargetBelow } from "@/lib/page-scroll";

describe("scrollTargetBelow", () => {
  it("puts the element the gap below the bars stuck to the top", () => {
    // The page is at 1000, the heading is 700px below the top of the screen, the bars end at 194px: it must move up to 194 + 12.
    const target = scrollTargetBelow(700, 1000, 194);
    expect(target).toBe(1000 + 700 - 194 - SCROLL_GAP);
    // After scrolling there, the heading is exactly where it was asked to be.
    expect(700 + 1000 - target).toBe(194 + SCROLL_GAP);
  });

  it("works from above the heading, below it and on it", () => {
    expect(scrollTargetBelow(900, 0, 130)).toBe(900 - 130 - SCROLL_GAP); // heading below the screen's top: scroll down to it
    expect(scrollTargetBelow(-400, 1500, 130)).toBe(1500 - 400 - 130 - SCROLL_GAP); // heading already scrolled past: scroll back up
    expect(scrollTargetBelow(130 + SCROLL_GAP, 640, 130)).toBe(640); // already exactly there: stay
  });

  it("follows a taller or shorter stack of bars, and a custom gap", () => {
    expect(scrollTargetBelow(600, 0, 211)).toBeLessThan(scrollTargetBelow(600, 0, 130));
    expect(scrollTargetBelow(600, 0, 130, 0)).toBe(470);
    expect(scrollTargetBelow(600, 0, 130, 40)).toBe(430);
  });

  it("never asks for a position above the top of the page", () => {
    expect(scrollTargetBelow(50, 0, 194)).toBe(0);
    expect(scrollTargetBelow(-20, 10, 194)).toBe(0);
  });

  it("returns whole pixels", () => {
    expect(Number.isInteger(scrollTargetBelow(512.4, 100.3, 193.6))).toBe(true);
  });
});
