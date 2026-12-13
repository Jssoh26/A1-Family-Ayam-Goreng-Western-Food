import Image from "next/image";
import { cx } from "../ui/styles";

/**
 * A wide menu-board artwork strip. The printed dish names are part of the
 * artwork (not translated), so the strip keeps a readable height and scrolls
 * sideways on narrow screens instead of shrinking the text away. The scroll
 * area is focusable so keyboard users can scroll it too.
 */
export function MenuBoardBanner({ src, width, height, alt, caption, scrollHint, fullSizeLabel, title, className, children }: {
  src: string; width: number; height: number; alt: string; caption: string; scrollHint: string; fullSizeLabel: string;
  title?: string; className?: string; children?: React.ReactNode;
}) {
  return (
    <figure className={cx("overflow-hidden rounded-[var(--radius-card)] bg-[#363435] text-cream shadow-[var(--shadow-card)]", className)}>
      {title && <h2 className="px-5 pt-5 font-display text-xl font-bold sm:px-6">{title}</h2>}
      <div className="overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-yolk" tabIndex={0} role="region" aria-label={`${alt}. ${scrollHint}`}>
        <Image src={src} alt={alt} width={width} height={height} sizes={`${width}px`} loading="lazy"
          className="block h-[22.4rem] w-auto max-w-none" />
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 text-sm text-cream/80 sm:px-6">
        <span>{caption} <span className="sm:hidden">{scrollHint}.</span></span>
        <span className="flex flex-wrap items-center gap-4">
          {children}
          <a href={src} target="_blank" rel="noopener" className="font-semibold text-yolk underline-offset-4 hover:underline">{fullSizeLabel} ↗</a>
        </span>
      </figcaption>
    </figure>
  );
}
