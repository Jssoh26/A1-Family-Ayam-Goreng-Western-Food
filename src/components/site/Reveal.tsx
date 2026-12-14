"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { staggerDelay } from "@/lib/motion";

/** "stagger" hides nothing itself: it only starts the `data-s` children inside it, one after another. */
export type RevealVariant = "up" | "fade" | "left" | "right" | "scale" | "mask" | "stagger";

/*
 * Scroll reveal. The look (distances, duration, easing) is in globals.css under "Scroll reveal"; this file only
 * decides WHEN an element is revealed.
 *  - One IntersectionObserver for the whole page (not one per element); no scroll listeners.
 *  - An element is revealed once and then forgotten, so nothing replays or flickers.
 *  - Content is visible without JavaScript: the hidden starting state exists only after `js-reveal` is set on <html>.
 *  - Content already on screen when the page wakes up is left alone (hiding it would make it blink).
 *  - Content above the viewport (after a reload mid-page, or a jump to a section) is shown without animating.
 *  - With prefers-reduced-motion nothing is ever hidden.
 */
let observer: IntersectionObserver | null = null;
let settled = false; // false only during the first moments after the document loads
let settleScheduled = false;

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const passed = !e.isIntersecting && e.boundingClientRect.top < 0; // already scrolled past
        if (!e.isIntersecting && !passed) continue;
        e.target.classList.add("is-visible");
        observer?.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  return observer;
}

function arm(el: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.classList.add("is-visible");
    return;
  }
  const rect = el.getBoundingClientRect();
  const onScreen = rect.top < window.innerHeight * 0.92 && rect.bottom > 0;
  // First load: what is already visible stays as it is. Later (a client-side navigation) it animates in.
  if (onScreen && !settled) el.classList.add("is-visible");
  document.documentElement.classList.add("js-reveal");
  if (!el.classList.contains("is-visible")) getObserver().observe(el);
  if (!settleScheduled) {
    // Every Reveal in the first batch of effects must still see "first load", so flip the flag two frames later.
    settleScheduled = true;
    requestAnimationFrame(() => requestAnimationFrame(() => { settled = true; }));
  }
}

export function Reveal({ children, className = "", delay = 0, index = 0, cols, variant = "up", as: Tag = "div" }: {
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
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    arm(el);
    return () => observer?.unobserve(el);
  }, []);
  const total = delay + (index ? staggerDelay(index, { cols }) : 0);
  const Component = Tag as React.ElementType; // a cast, not an annotation: an annotation would narrow back to the tag union
  return (
    <Component ref={ref} data-reveal={variant} className={`reveal ${className}`} style={total ? ({ "--d": `${total}ms` } as CSSProperties) : undefined}>
      {children}
    </Component>
  );
}
