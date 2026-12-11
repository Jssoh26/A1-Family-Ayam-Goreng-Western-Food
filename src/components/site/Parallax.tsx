"use client";
import { useEffect, useRef } from "react";

/**
 * Subtle parallax: moves its content vertically by `speed` × the element's distance from the
 * middle of the viewport. Runs only while the element is on screen (IntersectionObserver),
 * batches work in requestAnimationFrame, uses transform only, and is switched off for
 * prefers-reduced-motion. Keep speed small (0.05–0.2) so text never drifts out of place.
 */
export function Parallax({ children, speed = 0.12, className = "", max = 60 }: { children: React.ReactNode; speed?: number; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;
    let frame = 0;
    let active = false;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const offset = (r.top + r.height / 2 - window.innerHeight / 2) * -speed;
      const y = Math.max(-max, Math.min(max, offset));
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    };
    const onScroll = () => { if (active && !frame) frame = requestAnimationFrame(update); };
    const io = new IntersectionObserver(([e]) => { active = e.isIntersecting; if (active) onScroll(); }, { rootMargin: "120px 0px" });
    io.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      el.style.transform = "";
    };
  }, [speed, max]);
  return <div ref={ref} className={`will-change-transform ${className}`}>{children}</div>;
}
