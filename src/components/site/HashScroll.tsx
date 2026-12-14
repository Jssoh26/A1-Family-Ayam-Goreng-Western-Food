"use client";
import { useEffect } from "react";

/** Any of these means the reader has taken over, so we must never move the page after them. */
const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Opening an address that ends in a #section (a shared link such as /#visit or /our-story#journey-2019) should land on
 * that section. Pages stream in behind a loading spinner (app/[lang]/loading.tsx) and the content is revealed a moment later,
 * but the browser makes its one attempt to jump to the #section while the content is still hidden, so the jump can silently fail
 * and the visitor stays at the top. This makes the jump once the section is really on screen.
 *
 * - First load of a document only (it mounts once in the layout, so later in-site navigations are left to Next.js).
 * - Does nothing if the browser already got there (the page is not at the top any more) or the target does not exist.
 * - Stops for good the moment the reader scrolls, touches or presses a key, and after a few seconds.
 * - Event driven: a ResizeObserver reports when the hidden section gets a size; nothing polls.
 * - Instant, like the browser's own jump; the sticky-header offset comes from `scroll-padding-top` in globals.css.
 */
export function HashScroll() {
  useEffect(() => {
    let id: string;
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return; // a malformed address: nothing to find
    }
    const target = id ? document.getElementById(id) : null;
    if (!target) return;

    let timer = 0;
    const observer = new ResizeObserver(() => jump());
    function stop() {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const type of INPUT) window.removeEventListener(type, stop);
    }
    function jump() {
      if (target!.getClientRects().length === 0) return; // still hidden behind the loading spinner: wait for the reveal
      stop();
      if (window.scrollY > 0) return; // the browser got there, or the reader has already started scrolling
      target!.scrollIntoView({ block: "start", behavior: "instant" });
    }

    observer.observe(target);
    timer = window.setTimeout(stop, 8000);
    for (const type of INPUT) window.addEventListener(type, stop, { passive: true, once: true });
    jump(); // already shown: the usual case once the connection is fast
    return stop;
  }, []);
  return null;
}
