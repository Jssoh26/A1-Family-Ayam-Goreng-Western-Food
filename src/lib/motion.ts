/**
 * Motion helpers shared by the public site. Everything here is pure (no DOM), so it can be
 * unit-tested and reused on the server. The matching CSS tokens live in src/app/globals.css
 * (`--stagger`, `--dur-*`, `--ease-*`); tests/unit/motion.test.ts keeps the two in step.
 * The design rules are written up in docs/MOTION.md.
 */
import type { CSSProperties } from "react";

/** Gap between items of a staggered group (ms). Mirrors `--stagger` in globals.css. */
export const STAGGER_MS = 70;
/** A staggered group never makes its last item wait longer than this (ms). Mirrors `--stagger-max`. */
export const STAGGER_MAX_MS = 420;

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Decelerating curve (fast start, soft landing) for values we animate in JavaScript. */
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

/**
 * Delay (ms) for the nth item of a staggered group. With `cols`, the index wraps per row, so a long
 * grid reveals row by row instead of making the last cards wait seconds.
 */
export function staggerDelay(index: number, opts: { step?: number; cols?: number; max?: number } = {}): number {
  const { step = STAGGER_MS, cols, max = STAGGER_MAX_MS } = opts;
  const i = Math.max(0, Math.floor(index));
  const n = cols && cols > 0 ? i % Math.floor(cols) : i;
  return Math.min(max, n * step);
}

/** Distance (px) from the middle of the viewport to the middle of an element: positive when the element is below the middle. */
export function centreDelta(rect: { top: number; height: number }, viewportHeight: number): number {
  return rect.top + rect.height / 2 - viewportHeight / 2;
}

/**
 * How far (-1 … 1) an element's centre is from the middle of the viewport:
 * 0 when centred, 1 when it is a full half-viewport (plus half its own height) below the middle,
 * -1 when above. Handy for effects that need a normalised progress (fades, scale).
 */
export function viewportOffset(rect: { top: number; height: number }, viewportHeight: number): number {
  const span = viewportHeight / 2 + rect.height / 2;
  return span > 0 ? clamp(centreDelta(rect, viewportHeight) / span, -1, 1) : 0;
}

/**
 * Vertical shift (px) for a parallax layer: `speed` × the distance from the middle of the viewport, against the scroll,
 * and never more than `max`. The shift is 0 when the layer is where the reader is looking. A negative speed moves the
 * layer with (and a little faster than) the page, which reads as "nearer".
 */
export function parallaxShift(delta: number, speed: number, max: number): number {
  const limit = Math.abs(max);
  return clamp(delta * -speed, -limit, limit);
}

/** Inline style for a child that follows its parent's reveal in order: `<p data-s style={sIndex(2)}>` (see "Children that follow" in globals.css). */
export const sIndex = (n: number): CSSProperties => ({ "--s": n }) as CSSProperties;
