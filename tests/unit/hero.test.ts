import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MASCOT_SERVING } from "@/lib/mascot-assets";

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");
const css = read("src/app/globals.css");
const kitchen = read("src/components/site/HeroKitchen.tsx");
const home = read("src/app/[lang]/page.tsx");

/** The "Hero kitchen" part of the stylesheet. */
const block = css.slice(css.indexOf("Hero kitchen (components/site/HeroKitchen.tsx)"), css.indexOf("Dish cards (menu list"));

describe("hero stylesheet", () => {
  it("has a Hero kitchen section", () => {
    expect(block.length).toBeGreaterThan(500);
    expect(block).toContain("@keyframes kb-drop");
  });

  it("animates only transform and opacity (no layout, no paint-heavy properties)", () => {
    const frames = [...block.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)];
    expect(frames.length).toBeGreaterThanOrEqual(7);
    for (const [, name, body] of frames) {
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(props.length, name).toBeGreaterThan(0);
      for (const p of props) expect(["transform", "opacity"], `${name} animates ${p}`).toContain(p);
    }
  });

  it("has no glow, blur, shadow or sparkle", () => {
    expect(block).not.toMatch(/blur|drop-shadow|box-shadow|text-shadow|glow|sparkle|twinkle/i);
  });

  it("builds the burger once, but loops everything else only through .motion-loop (which is paused off screen)", () => {
    expect(block).toMatch(/\.kb-layer\s*\{[^}]*animation:[^;}]*both/);
    expect(block).not.toMatch(/\.kb-layer\s*\{[^}]*infinite/);
    for (const cls of [".kb-whole", ".kp-flame", ".kp-steam", ".kp-pan", ".kp-toss"]) {
      expect(block, cls).toMatch(new RegExp(`\\${cls}\\s*\\{[^}]*infinite`));
    }
    // The class is named twice: every loop sets `animation` as a shorthand (which resets the play state to "running"), so a rule
    // with one class would lose to whichever loop comes later in the file and the loops would keep running off screen.
    expect(css).toMatch(/\.motion-loop\.motion-loop\s*\{\s*animation-play-state:\s*paused/);
    expect(css).toMatch(/\[data-loop\]\[data-on\]\s+\.motion-loop\s*\{\s*animation-play-state:\s*running/);
  });

  // Keyed on the site's one motion setting since 25 Dec 2026 (footer switch, or the device's preference without a choice: lib/motion-pref.ts).
  it("switches the loops off when motion is off", () => {
    const reduced = css.slice(css.lastIndexOf('html[data-motion="off"] {', css.indexOf(".float-loop, .motion-loop")));
    expect(reduced).toMatch(/\.motion-loop[^}]*animation:\s*none\s*!important/);
  });
});

describe("hero kitchen markup", () => {
  it("is drawn with inline vector art: no image files, no downloads", () => {
    expect(/<image\b|<img\b|\bhref=|url\(|\.(png|jpe?g|gif)\b/i.test(kitchen)).toBe(false);
  });

  it("hides every drawing from assistive technology and keeps the pointer free for the buttons", () => {
    const svgs = kitchen.match(/<svg\b[^>]*>/g) ?? [];
    expect(svgs.length).toBe(2);
    for (const s of svgs) expect(s).toContain('aria-hidden="true"');
    expect(kitchen).toMatch(/className="pointer-events-none" aria-hidden="true"/);
  });

  it("shows no sparkle, ring or glow around the mascot", () => {
    expect(kitchen).not.toMatch(/sparkle|twinkle|blur-|shadow-|ring-|glow/i);
    const hero = home.slice(home.indexOf('id="hero"'), home.indexOf('id="heritage"'));
    expect(hero).not.toMatch(/HeroDecor|sparkle|twinkle|blur-3xl|ring-4|shadow-2xl|drop-shadow/i);
    expect(existsSync(path.join(root, "src/components/site/HeroDecor.tsx"))).toBe(false);
  });

  it("uses the transparent serving pose at its real size, first in the load order", () => {
    expect(kitchen).toContain("MASCOT_SERVING.src");
    expect(kitchen).toMatch(/width=\{MASCOT_SERVING\.width\} height=\{MASCOT_SERVING\.height\} priority/);
    expect(kitchen).not.toMatch(/\bblink\b/); // the blink overlay is drawn for the badge artwork only
    expect(MASCOT_SERVING.width / MASCOT_SERVING.height).toBeCloseTo(0.91, 2);
  });

  it("puts every loop inside a LoopScope, so nothing moves off screen", () => {
    expect(kitchen).toMatch(/<LoopScope className="hero-stage">[\s\S]*<\/LoopScope>/);
    const loops = (kitchen.match(/motion-loop/g) ?? []).length;
    expect(loops).toBeGreaterThanOrEqual(5);
  });
});

describe("home page hero", () => {
  it("is one picture stage next to the text, first on narrow screens", () => {
    expect(home).toContain("<HeroStage alt={h.mascotAlt} />");
    expect(home).toMatch(/order-1 md:order-none/);
    expect(home).toMatch(/order-2 md:order-none/);
  });

  it("keeps the text at the top on wide screens, so a taller picture never pushes the buttons down the first screen", () => {
    const grid = home.slice(home.indexOf('id="hero"')).match(/<div className="site-wrap[^"]*grid[^"]*"/)?.[0] ?? "";
    expect(grid).toContain("items-center"); // centred beside a shorter picture on tablets
    expect(grid).toContain("lg:items-start"); // top-aligned once the picture can be the taller one
  });
});
