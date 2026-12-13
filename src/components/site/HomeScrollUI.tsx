"use client";
import { useEffect, useRef, useState } from "react";
import { cx } from "../ui/styles";

/**
 * Orientation aids for the home page. Neither takes over scrolling: the page scrolls natively.
 * - A thin progress line under the header (all screen sizes), moved with transform only.
 * - Section dots on large screens: show where you are, and jump to a section (smooth scroll, which the
 *   browser turns off for prefers-reduced-motion; each section has a scroll margin for the sticky header).
 * One IntersectionObserver finds the current section; one rAF-throttled passive scroll listener drives the line.
 */
export function HomeScrollUI({ items, label }: { items: { id: string; label: string }[]; label: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(items[0]?.id);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    // The section crossing the line 40% down the viewport is the current one.
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
    }, { rootMargin: "-40% 0px -59% 0px" });
    els.forEach((e) => io.observe(e));
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(4)})`;
      setShown(window.scrollY > window.innerHeight * 0.35);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { io.disconnect(); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [items]);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]">
        <div ref={bar} className="h-full origin-left scale-x-0 bg-yolk-deep" />
      </div>
      <nav aria-label={label}
        className={cx("fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 transition-opacity duration-300 lg:block", shown ? "opacity-100" : "pointer-events-none opacity-0")}>
        <ul className="flex flex-col items-end gap-1">
          {items.map((i) => {
            const on = i.id === current;
            return (
              <li key={i.id}>
                <a href={`#${i.id}`} aria-current={on ? "true" : undefined} className="group flex h-7 items-center justify-end gap-2.5 rounded-full pl-2">
                  <span className={cx("rounded-full bg-charcoal px-2.5 py-1 text-xs font-semibold text-cream shadow transition duration-200",
                    "pointer-events-none translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100")}>{i.label}</span>
                  <span aria-hidden className={cx("block rounded-full ring-2 ring-white/80 transition-all duration-300", on ? "size-3.5 bg-yolk-deep" : "size-2.5 bg-charcoal/45 group-hover:bg-charcoal")} />
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
