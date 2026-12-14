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

/** Fill (0 … 1) of a line drawn in the page itself: the fraction of the distance from the first to the last anchor that the mark has covered. */
export function spanProgress(anchors: readonly number[], mark: number): number {
  const n = anchors.length;
  if (n < 2) return n === 1 && mark >= anchors[0] ? 1 : 0;
  const span = anchors[n - 1] - anchors[0];
  return span > 0 ? clamp((mark - anchors[0]) / span, 0, 1) : 0;
}

/** Which way each milestone sits relative to the active one, for styling ("past" = already read). */
export type MilestoneState = "past" | "active" | "upcoming";
export const milestoneState = (index: number, active: number): MilestoneState => (index < active ? "past" : index === active ? "active" : "upcoming");

/**
 * Where to scroll (document y) so milestone `anchorDocY` lands `above` px below the top of the viewport.
 * `above` should clear the sticky header (and the timeline's own sticky bar) and stay above the mark line so the
 * milestone counts as reached when the scroll ends.
 */
export function scrollTargetFor(anchorDocY: number, above: number, maxScroll: number): number {
  return clamp(Math.round(anchorDocY - above), 0, Math.max(0, maxScroll));
}
