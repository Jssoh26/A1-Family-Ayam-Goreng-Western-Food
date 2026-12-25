"use client";
import { useEffect, useRef, useState } from "react";
import { clamp } from "@/lib/motion";
import { cx } from "../ui/styles";
import { subscribeScroll } from "./scroll-engine";

/**
 * Orientation aids for the home page. Neither takes over scrolling: the page scrolls natively.
 * - A thin progress line under the header (all screen sizes), moved with transform only.
 * - Section dots on large screens: show where you are, and jump to a section (smooth scroll, unless motion is off; `html[data-site]`
 *   has a scroll padding that clears the sticky header). They leave when the footer reaches them, which is not one of the sections.
 * One IntersectionObserver finds the current section; the shared scroll scheduler (scroll-engine.ts) drives the line.
 */
export function HomeScrollUI({ items, label }: { items: { id: string; label: string }[]; label: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(items[0]?.id);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    // The section crossing the line 40% down the viewport is the current one.
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
    }, { rootMargin: "-40% 0px -59% 0px" });
    els.forEach((e) => io.observe(e));
    const footer = document.getElementById("site-footer");
    const stop = subscribeScroll(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      const p = max > 0 ? clamp(y / max, 0, 1) : 0;
      const clearOfFooter = !footer || footer.getBoundingClientRect().top > (window.innerHeight + (dots.current?.offsetHeight ?? 0)) / 2;
      const show = y > window.innerHeight * 0.35 && clearOfFooter;
      return () => {
        if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(4)})`;
        setShown(show);
      };
    });
    return () => { io.disconnect(); stop(); };
  }, [items]);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]">
        <div ref={bar} className="h-full origin-left scale-x-0 bg-yolk-deep" />
      </div>
      <nav ref={dots} aria-label={label}
        className={cx("fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 transition-opacity duration-300 lg:block", shown ? "opacity-100" : "pointer-events-none opacity-0")}>
        <ul className="flex flex-col items-end gap-1">
          {items.map((i) => {
            const on = i.id === current;
            return (
              <li key={i.id}>
                <a href={`#${i.id}`} aria-current={on ? "true" : undefined} className="group flex h-7 pointer-coarse:h-11 items-center justify-end gap-2.5 rounded-full pl-2">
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
