import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PULL_PX, TILT_DEG, across, pull, shareAfter, tilt } from "@/lib/pointer-effects";

const root = process.cwd();
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const script = readFileSync(path.join(root, "src/components/site/CursorFollower.tsx"), "utf8");

describe("leaning towards the mouse: numbers", () => {
  it("knows where the pointer is, and never goes past the edges", () => {
    expect([across(100, 100, 200), across(200, 100, 200), across(300, 100, 200)]).toEqual([-1, 0, 1]);
    expect([across(-500, 100, 200), across(900, 100, 200)]).toEqual([-1, 1]);
    expect(across(10, 0, 0)).toBe(0); // nothing measured yet
  });

  it("turns a card's face towards the pointer, gently", () => {
    expect(tilt(0, 0)).toEqual({ x: 0, y: 0 });
    expect(tilt(1, 0).y).toBe(TILT_DEG); // pointer on the right: the right side sinks
    expect(tilt(0, 1).x).toBe(-TILT_DEG); // pointer at the bottom: the bottom sinks
    expect(TILT_DEG).toBeLessThanOrEqual(6);
  });

  it("moves a button towards the pointer by no more than ten pixels", () => {
    expect(pull(0, 0)).toEqual({ x: 0, y: 0 });
    expect(pull(1, -1)).toEqual({ x: PULL_PX.x, y: -PULL_PX.y });
    expect(Math.max(PULL_PX.x, PULL_PX.y)).toBeLessThanOrEqual(10);
  });

  it("keeps the same pace on every screen", () => {
    expect(shareAfter(0.16, 1000 / 60)).toBeCloseTo(0.16, 10);
    const twice = shareAfter(0.16, 1000 / 120);
    expect(1 - (1 - twice) ** 2).toBeCloseTo(0.16, 10); // two frames at 120 Hz cover what one covers at 60 Hz
  });
});

describe("leaning towards the mouse: who may, and who does it", () => {
  it("exists only with a real hover, and is switched off with motion", () => {
    const calm = css.slice(css.indexOf("/* Calm version:"), css.indexOf("/* Where nobody has given that answer"));
    expect(calm).toMatch(/\.card-lift[^{]*\{ transform: none !important; \}/);
    expect(calm).toMatch(/\[data-magnet\] \{ translate: none !important; \}/);
    expect(calm).toMatch(/\.lamp \{ display: none; \}/);
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\[data-magnet\] \{/);
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{ \.lamp \{ display: block; \} \}/);
  });

  it("the lamp takes no clicks and is moved, never repainted", () => {
    expect(css).toMatch(/\.lamp \{[^}]*pointer-events: none/);
    expect(script).toMatch(/lamp\.style\.transform = /);
    expect(script).not.toMatch(/style\.(left|top|background)/);
  });

  it("the stylesheet has no other owner for `translate` on a main button", () => {
    const rules = [...css.matchAll(/\[data-magnet\][^{]*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(rules.some((r) => /translate: var\(--pull-x, 0\) var\(--pull-y, 0\)/.test(r))).toBe(true);
    expect(rules.filter((r) => /(^|[\s;])transform:/.test(r))).toEqual([]);
  });
});
