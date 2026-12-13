"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cx } from "../ui/styles";

/**
 * Home-page hero loop: a 12-second, muted, seamless video made from the owner's genuine
 * photos of the stall and its menu board (see scripts/hero-reel). It is decorative.
 *
 * Performance:
 * - the poster (first frame, 52 KB WebP) renders immediately, at a fixed 4:3 ratio, so nothing shifts;
 * - the video file is only requested after the page has loaded and the browser is idle,
 *   at 480 px wide on small screens and 800 px wide otherwise (~0.4 / 0.8 MB, H.264);
 * - it never loads under prefers-reduced-motion or Data Saver, and pauses while off screen;
 * - if the video fails, the poster simply stays.
 * WCAG 2.2.2: a visible button pauses and resumes it, and the choice is kept for the visit.
 */
const sourceFor = () => (window.matchMedia("(min-width: 640px)").matches ? "/brand/hero/hero-800.mp4" : "/brand/hero/hero-480.mp4");

export function HeroReel({ caption, pauseLabel, playLabel }: { caption: string; pauseLabel: string; playLabel: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"poster" | "playing" | "paused">("poster");
  const [canAnimate, setCanAnimate] = useState(false);
  const [shown, setShown] = useState(false); // true once a frame has actually played

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (reduce || saveData) return;
    let visible = true;
    let cancelled = false;
    const userPaused = () => sessionStorage.getItem("a1-hero-paused") === "1";
    const start = () => {
      if (cancelled) return;
      setCanAnimate(true);
      if (userPaused()) { setState("paused"); return; } // the visitor paused it earlier this visit: keep the poster
      v.src = sourceFor();
      v.play().catch(() => { /* autoplay refused: the poster stays */ });
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (!v.getAttribute("src") || userPaused()) return;
      if (visible) v.play().catch(() => {}); else v.pause();
    });
    io.observe(v);
    const idle = (cb: () => void) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200));
    const afterLoad = () => idle(start);
    if (document.readyState === "complete") afterLoad(); else window.addEventListener("load", afterLoad, { once: true });
    return () => { cancelled = true; io.disconnect(); window.removeEventListener("load", afterLoad); };
  }, []);

  function toggle() {
    const v = video.current;
    if (!v) return;
    if (!v.getAttribute("src")) v.src = sourceFor();
    if (state === "playing") { v.pause(); sessionStorage.setItem("a1-hero-paused", "1"); setState("paused"); }
    else { sessionStorage.removeItem("a1-hero-paused"); v.play().catch(() => {}); }
  }

  return (
    <figure className="relative">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] bg-charcoal shadow-2xl ring-4 ring-yolk/40">
        <Image src="/brand/hero/hero-poster.webp" alt="" fill priority sizes="(min-width: 768px) 460px, 92vw" className="object-cover" />
        <video ref={video} muted loop playsInline preload="none" aria-hidden tabIndex={-1} disablePictureInPicture disableRemotePlayback
          onPlaying={() => { setState("playing"); setShown(true); }} onPause={() => setState((s) => (s === "playing" ? "paused" : s))} onError={() => setState("poster")}
          className={cx("absolute inset-0 size-full object-cover transition-opacity duration-700", shown && state !== "poster" ? "opacity-100" : "opacity-0")} />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-charcoal/70 to-transparent" />
        {canAnimate && state !== "poster" && (
          <button type="button" onClick={toggle} aria-label={state === "playing" ? pauseLabel : playLabel} title={state === "playing" ? pauseLabel : playLabel}
            className="absolute right-3 bottom-3 inline-flex size-10 items-center justify-center rounded-full bg-charcoal/70 text-cream ring-1 ring-white/20 backdrop-blur transition hover:bg-charcoal focus-visible:outline-yolk">
            {state === "playing"
              ? <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="currentColor"><rect x="5" y="4" width="3.5" height="12" rx="1" /><rect x="11.5" y="4" width="3.5" height="12" rx="1" /></svg>
              : <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="currentColor"><path d="M6 4.5v11a1 1 0 0 0 1.5.86l9-5.5a1 1 0 0 0 0-1.72l-9-5.5A1 1 0 0 0 6 4.5z" /></svg>}
          </button>
        )}
        <div className="absolute bottom-3 left-3 flex items-center gap-2.5">
          <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={52} height={52} className="rounded-full shadow-lg ring-2 ring-yolk" />
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-cream/65">{caption}</figcaption>
    </figure>
  );
}
