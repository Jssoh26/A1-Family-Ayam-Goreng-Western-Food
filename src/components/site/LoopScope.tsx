"use client";
import { useEffect, useRef } from "react";

/**
 * Wraps decoration that loops forever (soft background drift, twinkles). The loops inside carry the `motion-loop` class and are
 * paused by CSS until this wrapper is on screen, so nothing animates unseen. One IntersectionObserver, no scroll listener.
 * Reduced-motion visitors get no loops at all (globals.css).
 */
export function LoopScope({ children, className = "", ...rest }: { children: React.ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-on", e.isIntersecting), { rootMargin: "60px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} data-loop className={className} {...rest}>{children}</div>;
}
