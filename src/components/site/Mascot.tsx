"use client";
import Image from "next/image";
import { useEffect, useRef, type CSSProperties } from "react";

/**
 * Centres and radii (in the artwork's own 400 × 400 units) of the mascot's two eyes. They belong to the artwork in
 * /brand/a1-family-ayam-goreng-logo.png and its circular badge, which share one drawing: update them if that art is ever replaced.
 */
const EYES: ReadonlyArray<readonly [x: number, y: number, r: number]> = [[187.3, 153.4, 15.2], [221.4, 156.1, 15.4]];
const FACE = "#ECE827"; // the flat yellow of the mascot's face
const INK = "#1d1a16";

/**
 * The mascot, brought to life without redrawing it. Wraps the existing logo artwork with:
 *  - a gentle float and breathing (CSS, transform only), running only while it is on screen;
 *  - a small friendly tilt, once, the first time it is mostly in view ("hello");
 *  - a reaction to the pointer (a tilt on hover) and to a press (a squish), on an inner wrapper so it never fights the float;
 *  - an occasional blink (`blink`): flat eyelids drawn over the same artwork for a split second every few seconds.
 * Everything here is decoration: the picture keeps its alt text, the overlay is hidden from assistive technology and ignores the
 * pointer, and visitors who prefer reduced motion get the still picture (see globals.css).
 */
export function Mascot({ src, alt, width = 400, height = 400, sizes, priority, className = "", imageClassName = "", amplitude = "sm", blink = false, helloDelay = 250 }: {
  src: string; alt: string; width?: number; height?: number; sizes?: string; priority?: boolean;
  /** Classes for the outer wrapper (layout). */
  className?: string;
  /** Classes for the picture itself. */
  imageClassName?: string;
  amplitude?: "sm" | "md";
  blink?: boolean;
  /** Wait (ms) before the hello tilt, e.g. until an entrance animation has finished. */
  helloDelay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let greeted = false;
    const io = new IntersectionObserver(
      ([e]) => {
        el.toggleAttribute("data-on", e.isIntersecting);
        if (!greeted && e.intersectionRatio >= 0.5) {
          greeted = true;
          el.querySelector(".mascot-hello")?.setAttribute("data-hello", "");
        }
      },
      { threshold: [0, 0.5] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-amp={amplitude} className={`mascot float-loop ${className}`}>
      <div className="mascot-hello" style={{ "--hello-delay": `${helloDelay}ms` } as CSSProperties}>
        <div className="mascot-react">
          <div className="relative">
            <Image src={src} alt={alt} width={width} height={height} sizes={sizes} priority={priority} className={imageClassName} />
            {blink && (
              <svg aria-hidden="true" viewBox="0 0 400 400" className="mascot-blink pointer-events-none absolute inset-0 size-full">
                {EYES.map(([x, y, r]) => (
                  <g key={x}>
                    <ellipse cx={x} cy={y} rx={r + 2} ry={r + 2} fill={FACE} />
                    <path d={`M${x - r * 0.72} ${y + r * 0.1} Q${x} ${y + r * 0.62} ${x + r * 0.72} ${y + r * 0.1}`} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
                  </g>
                ))}
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
