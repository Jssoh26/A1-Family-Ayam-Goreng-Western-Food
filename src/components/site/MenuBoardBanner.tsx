"use client";
import Image from "next/image";
import { useRef } from "react";
import { cx } from "../ui/styles";
import { Parallax } from "./Parallax";
import { Reveal } from "./Reveal";
import { sIndex } from "@/lib/motion";

/**
 * The stall's real menu board artwork, shown the same way on the home and menu pages.
 * - It animates into view as it scrolls on screen: the card rises and fades in, then the board is unrolled from the top
 *   edge (a wipe) while the picture settles a touch, and the caption follows. The wipe is on an inner layer, so the
 *   card's shadow is never clipped. The whole card also drifts a few pixels against the scroll on desktop (Parallax),
 *   never cropping the photo. Instant under prefers-reduced-motion.
 * - On wide screens the whole board fits; on narrow screens it keeps a readable height and scrolls
 *   sideways (the scroll area is focusable for keyboard users).
 * - Clicking or tapping the board opens it large in a native dialog (Esc, the close button or a click
 *   outside closes it), so nobody has to pinch-zoom. "View full size" still opens the original file.
 * The printed dish names are part of the artwork and aren't translated.
 */
export function MenuBoardBanner({ src, width, height, alt, caption, scrollHint, fullSizeLabel, enlargeLabel, closeLabel, title, className, children }: {
  src: string; width: number; height: number; alt: string; caption: string; scrollHint: string; fullSizeLabel: string;
  enlargeLabel: string; closeLabel: string; title?: string; className?: string; children?: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <Parallax speed={0.04} max={14}>
    <Reveal variant="up" as="figure" className={cx("overflow-hidden rounded-[var(--radius-card)] bg-[#363435] text-cream shadow-[var(--shadow-card)]", className)}>
      {title && <h2 className="px-5 pt-5 font-display text-xl font-bold sm:px-6">{title}</h2>}
      <div className="overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-yolk lg:overflow-visible" tabIndex={0} role="region" aria-label={`${alt}. ${scrollHint}`}>
        <button type="button" onClick={() => dialog.current?.showModal()} title={enlargeLabel} aria-label={enlargeLabel} aria-haspopup="dialog"
          className="group/board relative block cursor-zoom-in overflow-hidden lg:w-full">
          <span data-mask style={{ "--mask-r": "0px" } as React.CSSProperties} className="block">
            <Image src={src} alt={alt} width={width} height={height} sizes="(min-width: 1024px) 1152px, 1500px" loading="lazy" data-settle
              className="block h-[18rem] w-auto max-w-none sm:h-[22.4rem] lg:h-auto lg:w-full lg:max-w-full" />
          </span>
          <span aria-hidden className="pointer-events-none absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-full bg-charcoal/75 text-cream opacity-80 ring-1 ring-white/20 transition group-hover/board:opacity-100 group-hover/board:scale-105">
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3h5v5M8 17H3v-5M17 3l-5.5 5.5M3 17l5.5-5.5" /></svg>
          </span>
        </button>
      </div>
      <figcaption data-s style={sIndex(3)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 text-sm text-cream/80 sm:px-6">
        <span>{caption} <span className="lg:hidden">{scrollHint}.</span></span>
        <span className="flex flex-wrap items-center gap-4">
          {children}
          <a href={src} target="_blank" rel="noopener" className="inline-flex items-center font-semibold text-yolk underline-offset-4 hover:underline pointer-coarse:min-h-11">{fullSizeLabel} ↗</a>
        </span>
      </figcaption>

      <dialog ref={dialog} aria-label={alt} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="dialog-pop m-auto max-h-[92dvh] w-[min(96vw,1400px)] overflow-hidden rounded-2xl bg-[#363435] p-0 text-cream shadow-2xl backdrop:bg-black/70">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <p className="min-w-0 truncate text-sm text-cream/80">{caption}</p>
          <button type="button" onClick={() => dialog.current?.close()} className="inline-flex h-10 pointer-coarse:h-11 shrink-0 items-center rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">{closeLabel}</button>
        </div>
        <div className="max-h-[calc(92dvh-4rem)] overflow-auto overscroll-contain" tabIndex={0}>
          <Image src={src} alt="" width={width} height={height} sizes="2000px" className="block h-auto w-[max(100%,1500px)] max-w-none" />
        </div>
      </dialog>
    </Reveal>
    </Parallax>
  );
}
