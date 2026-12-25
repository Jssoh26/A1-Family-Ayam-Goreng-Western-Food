"use client";
import { useEffect, useRef } from "react";
import { centreDelta, parallaxShift } from "@/lib/motion";
import { calmMotion } from "@/lib/motion-pref";
import { requestScrollUpdate, subscribeScroll } from "./scroll-engine";

/** Parallax is switched off (not just slowed) on touch devices and small screens, where it would only cost battery and risk clipping, and whenever motion is off. */
const NOT_HERE = "(pointer: coarse), (max-width: 767px)";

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
    const device = window.matchMedia(NOT_HERE);
    const isOff = () => device.matches || calmMotion.matches;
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
      if (!isOff() && !stop) {
        stop = subscribeScroll(read);
        el.style.willChange = onScreen ? "transform" : "";
      }
      if (isOff() && stop) {
        stop();
        stop = null;
        reset();
      }
    };
    const io = new IntersectionObserver(
      ([e]) => {
        onScreen = e.isIntersecting;
        el.style.willChange = onScreen && !isOff() ? "transform" : "";
        if (onScreen) requestScrollUpdate();
      },
      { rootMargin: "120px 0px" },
    );
    io.observe(el);
    device.addEventListener("change", sync);
    calmMotion.addEventListener("change", sync);
    sync();
    return () => {
      io.disconnect();
      device.removeEventListener("change", sync);
      calmMotion.removeEventListener("change", sync);
      stop?.();
      reset();
    };
  }, [speed, max]);
  return <div ref={ref} data-parallax className={className}>{children}</div>;
}
