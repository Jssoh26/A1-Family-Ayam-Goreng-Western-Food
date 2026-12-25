import { calmMotion } from "./motion-pref";

/**
 * Page scrolling for the public site: where to scroll so that something lands clear of the bars stuck to the top of the
 * screen, and a scroll that glides for most visitors but jumps for anyone whose device asks for less motion.
 * `scrollTargetBelow` is pure (tests/unit/page-scroll.test.ts); the other two touch the page and only run in the browser.
 */

/** Space (px) left between the bottom edge of the sticky bars and the top of the thing that is scrolled to. */
export const SCROLL_GAP = 12;

/**
 * The scroll position (px from the top of the page) that puts an element `gap` px below the bottom edge of whatever is
 * stuck to the top of the screen. `elementTop` is where the element is now (getBoundingClientRect().top), `scrollY` is
 * where the page is now and `stuckBottom` is the bottom edge of the sticky bars while they are stuck. Never negative;
 * the browser itself stops a scroll at the end of the page.
 */
export function scrollTargetBelow(elementTop: number, scrollY: number, stuckBottom: number, gap: number = SCROLL_GAP): number {
  return Math.max(0, Math.round(elementTop + scrollY - stuckBottom - gap));
}

/** True when the site must keep still: the visitor switched motion off, or their device asks for less of it (motion-pref.ts). */
export function prefersReducedMotion(): boolean {
  return calmMotion.matches;
}

/** Scrolls the page to `top` px from its start: a smooth glide, or an instant jump when the visitor asked for reduced motion. */
export function scrollPageTo(top: number): void {
  window.scrollTo({ top, left: 0, behavior: prefersReducedMotion() ? "instant" : "smooth" });
}
