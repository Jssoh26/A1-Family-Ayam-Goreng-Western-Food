"use client";
import { useEffect, useRef } from "react";

export type RevealVariant = "up" | "fade" | "left" | "right" | "scale";

/**
 * Fades content in once when it scrolls into view (IntersectionObserver; no scroll listeners).
 * Uses only opacity and transform. With prefers-reduced-motion, content simply appears (CSS).
 * Content is visible without JavaScript: the hidden starting state only applies once the
 * script has marked the page with `js-reveal`.
 */
export function Reveal({ children, className = "", delay = 0, variant = "up", as: Tag = "div" }: {
  children: React.ReactNode; className?: string; delay?: number; variant?: RevealVariant; as?: "div" | "section" | "li" | "figure" | "article";
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    document.documentElement.classList.add("js-reveal");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} data-reveal={variant} className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </Tag>
  );
}
