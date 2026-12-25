/**
 * How things on the public site lean towards the mouse. Numbers only (unit-tested); CursorFollower.tsx knows where the pointer is and hands
 * the results to the stylesheet as custom properties. The smoothing is the stylesheet's own transition, so a card or a button follows softly,
 * can change its mind at any moment and settles back by itself when the pointer leaves: no animation loop of its own, nothing to clean up.
 */
import { clamp } from "./motion";

/** A dish card turns its face towards the pointer, by up to this much at its edges (degrees). */
export const TILT_DEG = 5;
/** A main button leans towards the pointer, by up to this much at its edges (px). */
export const PULL_PX = { x: 10, y: 7 } as const;

/** Where the pointer is across something: -1 at its start, 0 in the middle, 1 at its end. */
export const across = (at: number, start: number, size: number): number => (size > 0 ? clamp(((at - start) / size) * 2 - 1, -1, 1) : 0);

/** The card's turn about its horizontal (x) and vertical (y) axis, in degrees: the side under the pointer sinks a little. */
export const tilt = (nx: number, ny: number) => ({ x: 0 - ny * TILT_DEG, y: nx * TILT_DEG });

/** The button's shift, in px. */
export const pull = (nx: number, ny: number) => ({ x: nx * PULL_PX.x, y: ny * PULL_PX.y });

/**
 * For something that covers `share` of its remaining way in every frame of a 60 Hz screen: the share to cover after `ms` milliseconds, so it
 * takes the same time on a 120 or 144 Hz screen.
 */
export const shareAfter = (share: number, ms: number): number => 1 - (1 - share) ** ((ms * 60) / 1000);
