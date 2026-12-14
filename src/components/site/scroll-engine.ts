/**
 * One shared scroll/resize scheduler for every scroll-linked effect on the public site
 * (parallax, the timeline, the progress line, the header colour).
 *
 * Why: several components each running their own scroll listener and rAF loop means several
 * layout reads and writes per frame, interleaved, which is how scroll jank starts. Here there is
 * one passive listener and at most one animation frame per scroll burst. Each subscriber gives a
 * *reader* that measures (reads layout) and may return a *writer* that applies the result. All
 * readers run first, then all writers, so the browser lays out once per frame, not once per effect.
 *
 * Nothing runs while the page is still: a frame is requested only by a scroll or resize event
 * (or once when something subscribes, to paint its first state). No continuous loop, and no
 * scroll hijacking: the page scrolls natively and this only observes it.
 */
export type ScrollWriter = () => void;
/** Measure now. Return a function that applies the result, or nothing if there is nothing to change. */
export type ScrollReader = () => ScrollWriter | void;

const readers = new Set<ScrollReader>();
let frame = 0;
let listening = false;

function run() {
  frame = 0;
  const writers: ScrollWriter[] = [];
  for (const read of readers) {
    try {
      const write = read();
      if (write) writers.push(write);
    } catch (err) {
      // One broken effect must not stop the others (or the page). Report it and drop it.
      console.error("[scroll-engine] a scroll reader failed and was removed", err);
      readers.delete(read);
    }
  }
  for (const write of writers) {
    try {
      write();
    } catch (err) {
      console.error("[scroll-engine] a scroll writer failed", err);
    }
  }
}

/** Ask for one update on the next frame (safe to call many times: they share a frame). */
export function requestScrollUpdate(): void {
  if (typeof window === "undefined" || frame) return;
  frame = window.requestAnimationFrame(run);
}

/** Start reading on scroll and resize. Returns the unsubscribe function. */
export function subscribeScroll(read: ScrollReader): () => void {
  readers.add(read);
  if (!listening) {
    listening = true;
    window.addEventListener("scroll", requestScrollUpdate, { passive: true });
    window.addEventListener("resize", requestScrollUpdate, { passive: true });
  }
  requestScrollUpdate(); // paint the starting state once
  return () => {
    readers.delete(read);
    if (readers.size === 0 && listening) {
      listening = false;
      window.removeEventListener("scroll", requestScrollUpdate);
      window.removeEventListener("resize", requestScrollUpdate);
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    }
  };
}
