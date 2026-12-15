/**
 * Scroll maths for the "Our Journey" timeline. Pure functions of numbers, so they can be tested on their own and so
 * the component only has to measure the page, not decide anything.
 *
 * Everything here is a function of the CURRENT scroll position only (a milestone's marker and the screen height).
 * There is no "has been seen" flag and no timer, so the result is the same when scrolling down, back up, fast, slowly,
 * after a resize, or after opening the page at a #journey-2012 address: the page is scrubbed, not triggered.
 *
 * `anchor` is the viewport y (px) of a milestone's marker (the dot on the line); `height` is the screen height (px).
 */
import { clamp } from "./motion";

/**
 * Where the tip of the gold line sits, as a fraction of the screen height. A little below the middle: by the time a
 * milestone's marker reaches the tip, the whole milestone is on screen and fully arrived, so readable text is never dim.
 */
export const HEAD = 0.62;
/** A milestone starts to appear when its marker is this far down the screen (fraction of the height): just above the bottom edge. */
export const APPEAR = 0.96;

/** Soft start and soft landing (0 … 1 in, 0 … 1 out). */
export const smoothstep = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/** Viewport y (px) of the tip of the line. */
export const headLine = (height: number): number => HEAD * Math.max(0, height);

/**
 * How far a milestone has arrived (0 … 1): 0 while its marker is at or below `APPEAR` of the screen height, 1 once the
 * marker has reached the tip of the line, smooth in between. It only ever depends on `anchor`, so it is exactly reversible.
 */
export function appear(anchor: number, height: number): number {
  const from = APPEAR * height;
  const to = HEAD * height;
  if (!(from > to)) return anchor <= to ? 1 : 0;
  return smoothstep((from - anchor) / (from - to));
}

/**
 * Where a milestone is relative to the tip of the line, as a fraction of the screen height (-1 … 1): 0 on the tip,
 * positive below it (still to come), negative above it (already passed). Used for a little parallax on the big years.
 */
export function drift(anchor: number, height: number): number {
  return height > 0 ? clamp((anchor - headLine(height)) / height, -1, 1) : 0;
}

/**
 * How much of each stretch of line is filled (0 … 1), given the viewport y of every marker and, as the last entry, the
 * end of the line. Stretch i runs from `anchors[i]` to `anchors[i + 1]`; it is full once the tip has passed its end and
 * empty until the tip reaches its start, so the fill's tip is exactly where the tip of the line is.
 */
export function gapFills(anchors: readonly number[], head: number): number[] {
  const fills: number[] = [];
  for (let i = 0; i + 1 < anchors.length; i++) {
    const gap = anchors[i + 1] - anchors[i];
    fills.push(gap > 0 ? clamp((head - anchors[i]) / gap, 0, 1) : head >= anchors[i] ? 1 : 0);
  }
  return fills;
}
