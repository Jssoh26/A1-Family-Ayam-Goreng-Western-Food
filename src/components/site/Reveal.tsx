"use client";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { staggerDelay } from "@/lib/motion";
import { calmMotion } from "@/lib/motion-pref";

/** "stagger" hides nothing itself: it only starts the `data-s` children inside it, one after another. */
export type RevealVariant = "up" | "fade" | "left" | "right" | "scale" | "mask" | "stagger";

/*
 * Scroll reveal. The look (distances, duration, easing) is in globals.css under "Scroll reveal"; this file only
 * decides WHEN an element is hidden and WHEN it is revealed.
 *  - One IntersectionObserver for the whole page (not one per element); no scroll listeners.
 *  - An element is revealed once and then forgotten, so nothing replays or flickers.
 *  - Only content that is still to be scrolled to is ever hidden (`is-armed`, set per element): blocks that start fully below
 *    the screen. Anything that starts on the screen, or above it, is left exactly as it is. A page-wide "hide everything" switch used to hide first-screen blocks that
 *    had not been hydrated yet, so they vanished a moment after appearing and faded back in about half a second later
 *    (measured on the Contact page: visible at 0 ms, hidden from 40 ms, back from 520 ms). Contact details and the form
 *    must never wait for an entrance.
 *  - Content is visible without JavaScript: nothing is hidden until this script arms an element.
 *  - A page streams in behind a loading spinner, so a block can be armed while it is still held back and then be shown on the
 *    first screen. While the document is still arriving (the reader has not scrolled; its load event is not over, or ended less
 *    than 1.5 s ago) such a block is shown at once.
 *  - The scroll observer waits until 8 % of the screen is covered, which suits content being scrolled to. On its own it would leave a
 *    block that starts in the last few pixels of the first screen hidden until the reader scrolls (measured before the arrival
 *    observer below existed: on the Reviews page at 1440x900 the footer began 21 px above the bottom edge and stayed hidden). So
 *    until the reader first scrolls, a second observer with no margin shows any armed block that overlaps the screen at all.
 *  - `enter`: content the reader has just asked for (the menu's category tabs) is mounted on screen after the page has arrived,
 *    so it is hidden for a moment and enters, staggered, like content scrolled into view.
 *  - With motion off (the footer switch, or a device that asks for less motion) nothing is ever hidden.
 */
let observer: IntersectionObserver | null = null; // the scroll observer
let arrivalObserver: IntersectionObserver | null = null; // see getArrivalObserver

const ARRIVAL_GRACE_MS = 1500;
/** True while the document is still arriving and the reader has not scrolled: what shows up now was meant to be there from the start. */
function arriving(): boolean {
  if (window.scrollY >= 8) return false;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const loaded = nav?.loadEventEnd ?? 0; // 0 until the load event has finished
  return loaded === 0 || performance.now() < loaded + ARRIVAL_GRACE_MS;
}

/** Shows elements in their final state without an animation: transitions are off for one frame (see .reveal-now in globals.css). */
function showAtOnce(els: Element[]) {
  if (!els.length) return;
  for (const el of els) el.classList.add("reveal-now", "is-visible");
  void document.documentElement.offsetWidth; // one forced style pass for the whole batch: the end state is applied with no transition
  requestAnimationFrame(() => { for (const el of els) el.classList.remove("reveal-now"); });
}

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      const arrived = arriving();
      const atOnce: Element[] = [];
      for (const e of entries) {
        const passed = !e.isIntersecting && e.boundingClientRect.top < 0; // already scrolled past
        if (!e.isIntersecting && !passed) continue;
        if (arrived && e.isIntersecting) atOnce.push(e.target);
        else e.target.classList.add("is-visible");
        observer?.unobserve(e.target);
        arrivalObserver?.unobserve(e.target);
      }
      showAtOnce(atOnce);
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  return observer;
}

/** Until the reader first scrolls: shows an armed block as soon as any part of it is on the screen (see the header comment). */
function getArrivalObserver(): IntersectionObserver {
  arrivalObserver ??= new IntersectionObserver((entries) => {
    if (window.scrollY >= 8) { // the reader has taken over: the scroll observer does the rest
      arrivalObserver?.disconnect();
      arrivalObserver = null;
      return;
    }
    const arrived = arriving();
    const atOnce: Element[] = [];
    for (const e of entries) {
      if (!e.isIntersecting || e.target.classList.contains("is-visible")) continue;
      if (arrived) atOnce.push(e.target);
      else e.target.classList.add("is-visible"); // later than the arrival: its normal entrance
      observer?.unobserve(e.target);
      arrivalObserver?.unobserve(e.target);
    }
    showAtOnce(atOnce);
  });
  return arrivalObserver;
}

/** Everything mounted in one React commit is measured together, then changed together (no read-write-read thrashing). */
const pending: { el: HTMLElement; enter: boolean }[] = [];
function arm(el: HTMLElement, enter: boolean) {
  pending.push({ el, enter });
  if (pending.length === 1) queueMicrotask(flush); // after the commit has finished, before the browser paints
}

function flush() {
  const batch = pending.splice(0);
  document.documentElement.classList.add("js-reveal"); // the script is running (the end-to-end tests wait for this)
  if (calmMotion.matches) return; // nothing is ever hidden
  const vh = window.innerHeight;
  const arrived = arriving();
  const measured = batch.map(({ el, enter }) => {
    const r = el.getBoundingClientRect();
    const displayed = el.getClientRects().length > 0; // false while the page's content is still held back behind the loading spinner
    // Fully below the screen: wait for the scroll. Anything that starts on the screen (even in its last few pixels) was painted
    // from the server's HTML and stays as it is; hiding it now would make it vanish.
    return { el, hide: !displayed || r.top >= vh || (enter && !arrived && r.bottom > 0) };
  });
  for (const { el, hide } of measured) {
    if (!hide) continue;
    el.classList.add("is-armed");
    getObserver().observe(el);
    if (window.scrollY < 8) getArrivalObserver().observe(el);
  }
}

// Arming has to happen before the first paint of content that is mounted later (a category switch), or it would blink.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function Reveal({ children, className = "", delay = 0, index = 0, cols, variant = "up", as: Tag = "div", enter = false }: {
  children: React.ReactNode;
  className?: string;
  /** Extra delay in ms (on top of the stagger). */
  delay?: number;
  /** Position in a group of siblings; later items start a little later (see staggerDelay). */
  index?: number;
  /** Items per row, so each row of a grid starts its cascade again from the left. */
  cols?: number;
  variant?: RevealVariant;
  as?: "div" | "section" | "li" | "figure" | "article";
  /** Animate in even when mounted on screen after the page has arrived (content the reader asked for, such as another menu category). */
  enter?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useBeforePaint(() => {
    const el = ref.current;
    if (!el) return;
    arm(el, enter);
    return () => {
      observer?.unobserve(el);
      arrivalObserver?.unobserve(el);
    };
  }, []);
  const total = delay + (index ? staggerDelay(index, { cols }) : 0);
  const Component = Tag as React.ElementType; // a cast, not an annotation: an annotation would narrow back to the tag union
  return (
    <Component ref={ref} data-reveal={variant} className={`reveal ${className}`} style={total ? ({ "--d": `${total}ms` } as CSSProperties) : undefined}>
      {children}
    </Component>
  );
}
