/**
 * Scroll maths for the "Our Journey" timeline. Pure functions of numbers so they can be tested on
 * their own and so the component only has to measure the page, not decide anything.
 *
 * `anchors` are the viewport-y positions (px, top → bottom, ascending) of each milestone's heading;
 * `mark` is the viewport-y of the reading line. A milestone is "reached" once its anchor is at or above the mark.
 */
import { clamp } from "./motion";

/** Index of the milestone the reader is on: the last one whose anchor is at or above the mark (0 before the first). */
export function activeMilestone(anchors: readonly number[], mark: number): number {
  let active = 0;
  for (let i = 0; i < anchors.length; i++) if (anchors[i] <= mark) active = i;
  return active;
}

/**
 * Fill (0 … 1) of a rail whose milestones are evenly spaced: the line reaches milestone i exactly when its anchor
 * reaches the mark, and fills smoothly in between (so it is not a step function). 0 before the first, 1 after the last.
 */
export function railProgress(anchors: readonly number[], mark: number): number {
  const n = anchors.length;
  if (n === 0) return 0;
  if (n === 1) return mark >= anchors[0] ? 1 : 0;
  if (mark <= anchors[0]) return 0;
  if (mark >= anchors[n - 1]) return 1;
  let i = 0;
  while (i < n - 2 && anchors[i + 1] <= mark) i++;
  const gap = anchors[i + 1] - anchors[i];
  const frac = gap > 0 ? (mark - anchors[i]) / gap : 1;
  return clamp((i + frac) / (n - 1), 0, 1);
}

/**
 * Fill (0 … 1) of the line segment that joins milestone `index` to the next one, given the overall rail progress.
 * A line drawn through the page is built from one segment per gap, so the tip of the fill sits exactly where the reading line is.
 */
export function segmentFill(progress: number, index: number, count: number): number {
  return clamp(progress * Math.max(0, count - 1) - index, 0, 1);
}

/** Which way each milestone sits relative to the active one, for styling ("past" = already read). */
export type MilestoneState = "past" | "active" | "upcoming";
export const milestoneState = (index: number, active: number): MilestoneState => (index < active ? "past" : index === active ? "active" : "upcoming");

/**
 * How far down the space below the sticky bars the reading line sits (0 = right under the bars, 1 = bottom of the screen).
 * The CSS floor on a milestone's height in globals.css (`.j-step`, "40vh") is this same number: keep them in step
 * (tests/unit/motion.test.ts checks it).
 */
export const MARK = 0.4;

/** Viewport y (px) of the reading line, for sticky bars covering the top `inset` px of a screen `height` px tall. */
export function readingLine(inset: number, height: number): number {
  return inset + MARK * Math.max(0, height - inset);
}

/**
 * Viewport y (px) where a milestone is put when it is scrolled to: a little clear of the sticky bars, and always above the
 * reading line, so that it counts as reached.
 */
export function landingOffset(inset: number, mark: number): number {
  return Math.min(inset + 28, mark - 8);
}

/**
 * Where to scroll (document y) so that milestone `index` is the one `activeMilestone` reports once the scroll ends.
 *
 * The milestone goes `above` px below the top of the screen (see `landingOffset`). A short milestone on a tall screen
 * cannot always stay there: the next one would already be above the reading line and would count instead, so the
 * clicked year would not be the highlighted one. Then it stops higher up the page, just far enough that the next
 * milestone is `margin` px below the line. `anchors` are document y positions, ascending, like `activeMilestone`'s.
 * When the page cannot scroll that far (`maxScroll`) the milestone simply lands as near as it can.
 */
export function landingScroll(anchors: readonly number[], index: number, above: number, mark: number, maxScroll: number, margin = 6): number {
  const here = anchors[index];
  if (here === undefined) return 0;
  const next = anchors[index + 1];
  const wanted = here - above;
  const reached = here - mark + margin; // scrolled at least this far, the milestone is past the reading line
  const notYet = next === undefined ? Infinity : next - mark - margin; // scrolled further than this, the next one is too
  const y = reached <= notYet ? clamp(wanted, reached, notYet) : wanted; // no room for both (milestones almost touching): keep it simple
  return clamp(Math.round(y), 0, Math.max(0, maxScroll));
}
