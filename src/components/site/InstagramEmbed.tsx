"use client";
import { useEffect, useRef, useState } from "react";
import { cx } from "../ui/styles";

/**
 * The room kept free for a post until Instagram says how tall it is: a picture of 4 : 5 and 208 px for Instagram's own bars. Measured on the
 * featured Reel at six widths (288 to 448 px, December 2026), where it was exact and nothing on the page moved. A post of another shape may
 * differ: it still gets the height it reports, and the page moves by the difference.
 */
const RESERVED = "calc(125% + 208px)"; // as padding, so the percentage is of the width

/**
 * Instagram's official embed for one public post (the same player as "Embed" on
 * instagram.com). Videos and Reels play inside it, with Instagram's own controls.
 * The iframe is only created once it nears the screen and its width is known (Instagram
 * lays the post out once, for the width it has when it loads), is reloaded if that width
 * changes a lot (e.g. a phone is rotated), and grows to the height Instagram reports
 * through postMessage, so there is no inner scrollbar.
 * Instagram sets its own cookies inside the frame; the Privacy Policy says so.
 */
export function InstagramEmbed({ shortcode, title, className, captioned = false }: {
  shortcode: string; title: string; className?: string; captioned?: boolean;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0); // rounded to 40 px steps, 0 until visible
  const widthRef = useRef(0);
  // The height Instagram reported, and the width it was for (a reload at a new width starts over).
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null);
  const height = measured && measured.w === width ? measured.h : null;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let near = false;
    const measure = () => {
      if (!near) return;
      widthRef.current = Math.round(el.getBoundingClientRect().width / 40) * 40;
      setWidth(widthRef.current);
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near = true; measure(); io.disconnect(); } }, { rootMargin: "600px 0px" });
    const ro = new ResizeObserver(measure);
    io.observe(el);
    ro.observe(el);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== "https://www.instagram.com" || e.source !== ref.current?.contentWindow || typeof e.data !== "string") return;
      try {
        const m = JSON.parse(e.data) as { type?: string; details?: { height?: unknown } };
        const h = m.details?.height;
        if (m.type === "MEASURE" && typeof h === "number" && h > 100 && h < 4000) setMeasured({ w: widthRef.current, h: Math.ceil(h) });
      } catch { /* not a message for us */ }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  const safe = /^[A-Za-z0-9_-]{5,40}$/.test(shortcode) ? shortcode : null;
  if (!safe) return null;
  return (
    <div ref={box} className={cx("relative overflow-hidden rounded-2xl bg-paper shadow-[var(--shadow-card)] ring-1 ring-line", className)} style={height === null ? { paddingBottom: RESERVED } : undefined}>
      {height === null && (
        <div aria-hidden className="skeleton-pulse absolute inset-0 bg-gradient-to-b from-cream-deep/60 to-paper" />
      )}
      {width > 0 && <iframe key={width} ref={ref} src={`https://www.instagram.com/p/${safe}/embed/${captioned ? "captioned/" : ""}`} title={title}
        allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen scrolling="no"
        referrerPolicy="strict-origin-when-cross-origin" style={height === null ? undefined : { height }}
        className={cx("block w-full border-0 bg-transparent", height === null ? "absolute inset-0 h-full" : "relative")} />}
    </div>
  );
}
