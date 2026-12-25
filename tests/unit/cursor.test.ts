import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");
const css = read("src/app/globals.css");
const source = read("src/components/site/CursorFollower.tsx");

/** The cursor part of the stylesheet. */
const block = css.slice(css.indexOf("Desktop cursor accent (components/site/CursorFollower.tsx)"), css.indexOf("display: none; }", css.indexOf('html[data-motion="off"] :is(.cursor-ring')) + 20);

describe("cursor accent: style", () => {
  it("is a golden ring and a yolk dot, each with a dark edge so it reads on light and dark backgrounds", () => {
    expect(block).toMatch(/\.cursor-ring\s*\{[^}]*border:\s*2px solid var\(--color-yolk-deep\)/);
    expect(block).toMatch(/\.cursor-ring\s*\{[^}]*box-shadow:\s*0 0 0 1\.5px rgb\(29 26 22/);
    expect(block).toMatch(/\.cursor-dot\s*\{[^}]*background:\s*var\(--color-yolk\)/);
    expect(block).toMatch(/\.cursor-dot\s*\{[^}]*box-shadow:\s*0 0 0 1\.5px rgb\(29 26 22/);
  });

  it("never catches the pointer, so clicks, text selection and forms are untouched", () => {
    for (const cls of [".cursor-ring", ".cursor-dot"]) {
      expect(block, cls).toMatch(new RegExp(`\\${cls}\\s*\\{[^}]*pointer-events:\\s*none`));
      expect(block, cls).toMatch(new RegExp(`\\${cls}\\s*\\{[^}]*position:\\s*fixed`));
    }
  });

  // Since 25 Dec 2026 "motion off" is the site's own setting (the footer switch or, without a choice, the device's preference: lib/motion-pref.ts).
  it("is hidden on touch screens and whenever motion is off", () => {
    expect(block).toMatch(/@media \(hover: none\), \(pointer: coarse\) \{ \.cursor-ring, \.cursor-dot \{ display: none; \} \}/);
    expect(block).toMatch(/html\[data-motion="off"\] :is\(\.cursor-ring, \.cursor-dot\) \{ display: none; \}/);
  });

  it("moves nothing but opacity and colour in CSS (the position is a transform set by the script)", () => {
    const transitions = [...block.matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1]);
    expect(transitions.length).toBeGreaterThan(0);
    for (const t of transitions) expect(t).not.toMatch(/\b(width|height|left|top|margin|padding)\b/);
  });
});

describe("cursor accent: behaviour", () => {
  it("never hides or replaces the real cursor and never blocks selection or events", () => {
    expect(css).not.toMatch(/cursor:\s*none/);
    expect(source).not.toMatch(/cursor\s*[:=]\s*["']?none|user-select|userSelect|preventDefault|stopPropagation/);
  });

  it("runs only for a mouse (a precise, hovering pointer) and not while motion is off, and follows the footer switch at once", () => {
    expect(source).toContain('(hover: hover) and (pointer: fine)');
    expect(source).toMatch(/if \(calmMotion\.matches\) return stop\(\);/);
    expect(source).toMatch(/calmMotion\.addEventListener\("change", sync\)/);
    expect(source).toMatch(/pointerType !== "mouse"\) return/);
  });

  it("listens passively, hides itself when the mouse leaves the page, and cleans up", () => {
    expect(source).toMatch(/addEventListener\("pointermove", onMove, \{ passive: true \}\)/);
    expect(source).toMatch(/addEventListener\("pointerdown", onDown, \{ passive: true \}\)/);
    expect(source).toContain('"pointerleave", onLeave');
    expect(source).toContain("removeEventListener");
    expect(source).toContain("cancelAnimationFrame");
  });

  it("gives feedback over links, buttons, dish cards and text fields", () => {
    expect(source).toMatch(/a\[href\], button, summary/);
    expect(source).toContain('[data-cursor="card"]');
    expect(source).toMatch(/input, textarea/);
  });

  it("is hidden from assistive technology", () => {
    expect((source.match(/aria-hidden/g) ?? []).length).toBe(2);
  });
});
