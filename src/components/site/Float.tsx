"use client";
import { useEffect, useRef } from "react";

/**
 * A gentle, endless float for decorative artwork (the mascot). The animation is CSS
 * (transform only) and is paused whenever the element is off screen, so nothing runs
 * unseen. Reduced-motion visitors get a still image (see globals.css).
 */
export function Float({ children, className = "", amplitude = "sm" }: { children: React.ReactNode; className?: string; amplitude?: "sm" | "md" }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-on", e.isIntersecting), { rootMargin: "80px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} data-amp={amplitude} className={`float-loop ${className}`}>{children}</div>;
}
