"use client";
import { useEffect, useRef } from "react";
import { centreDelta, parallaxShift } from "@/lib/motion";
import { requestScrollUpdate, subscribeScroll } from "./scroll-engine";

/** Parallax is switched off (not just slowed) for reduced motion, touch devices and small screens, where it would only cost battery and risk clipping. */
const OFF = "(prefers-reduced-motion: reduce), (pointer: coarse), (max-width: 767px)";

/**
 * Subtle parallax: moves its content vertically by `speed` × its distance from the middle of the viewport
 * (never more than `max` px). Keep speed small (0.05–0.2) so nothing drifts out of place; a negative speed
 * moves the layer with the page, a positive one against it.
 *
 * - transform only (no layout work), and only while the element is near the screen;
 * - shares the one scroll scheduler (scroll-engine.ts) instead of owning a listener;
 * - `will-change` is set only while the element is on screen, not permanently;
 * - decorative content only: it never changes what is readable or clickable.
 */
export function Parallax({ children, speed = 0.12, className = "", max = 60 }: { children: React.ReactNode; speed?: number; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const off = window.matchMedia(OFF);
    let onScreen = false;
    let applied = 0; // the shift currently on the element (getBoundingClientRect includes it)
    let stop: (() => void) | null = null;

    const read = () => {
      if (!onScreen) return;
      const rect = el.getBoundingClientRect();
      const y = parallaxShift(centreDelta({ top: rect.top - applied, height: rect.height }, window.innerHeight), speed, max);
      return () => {
        applied = y;
        el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      };
    };
    const reset = () => {
      applied = 0;
      el.style.transform = "";
      el.style.willChange = "";
    };
    const sync = () => {
      if (!off.matches && !stop) stop = subscribeScroll(read);
      if (off.matches && stop) {
        stop();
        stop = null;
        reset();
      }
    };
    const io = new IntersectionObserver(
      ([e]) => {
        onScreen = e.isIntersecting;
        el.style.willChange = onScreen && !off.matches ? "transform" : "";
        if (onScreen) requestScrollUpdate();
      },
      { rootMargin: "120px 0px" },
    );
    io.observe(el);
    off.addEventListener("change", sync);
    sync();
    return () => {
      io.disconnect();
      off.removeEventListener("change", sync);
      stop?.();
      reset();
    };
  }, [speed, max]);
  return <div ref={ref} data-parallax className={className}>{children}</div>;
}
