import Image from "next/image";
import { cx } from "../ui/styles";
import { mediaSrc } from "@/lib/media-src";

/**
 * Shows the dish's photo. Photos not taken of the actual plated dish (for
 * example the stall's menu-board pictures, which say "for illustration purposes
 * only") carry a visible "Illustrative photo" label. When there is no photo we
 * show an empty plate, drawn, with the logo on it: clearly NOT a food photo.
 */
export interface FoodImageLabels { illustration: string; photoSoon: string; photoSoonAria: string }
const FOOD_EN: FoodImageLabels = { illustration: "Illustrative photo", photoSoon: "Photo coming soon", photoSoonAria: "{name} — photo coming soon" };

export function FoodImage({ image, name, className, sizes = "(min-width: 1024px) 400px, 50vw", priority, labels = FOOD_EN }: {
  image: { path: string; alt: string; isRealPhoto: boolean } | null; name: string; className?: string; sizes?: string; priority?: boolean; labels?: FoodImageLabels;
}) {
  if (image) {
    return (
      <div className={cx("relative overflow-hidden bg-cream-deep", className)}>
        {/* The wrapper settles into place when its card is revealed (data-settle); the picture inside eases up on hover (inside a `group`). */}
        <div data-settle className="absolute inset-0">
          <Image src={mediaSrc(image.path)} alt={image.alt || name} fill sizes={sizes} priority={priority} className="object-cover transition-transform duration-(--dur-slow) ease-(--ease-brand) group-hover:scale-[1.05]" />
        </div>
        {!image.isRealPhoto && (
          <span className="absolute bottom-2 left-2 rounded-full bg-charcoal/80 px-2 py-0.5 text-[0.65rem] font-semibold text-cream">{labels.illustration}</span>
        )}
      </div>
    );
  }
  return (
    <div className={cx("@container/photo relative flex flex-col items-center justify-center gap-2 overflow-hidden bg-cream-deep sm:gap-3", className)} role="img" aria-label={labels.photoSoonAria.replace("{name}", name)}>
      <div className="relative w-[66%] max-w-80 @max-[11.5rem]/photo:mt-3 @max-[9.5rem]/photo:w-[56%] transition-transform duration-(--dur-slow) ease-(--ease-brand) group-hover:scale-[1.05]">
        <svg viewBox="0 0 200 112" fill="none" strokeLinecap="round" strokeLinejoin="round" className="block w-full" aria-hidden>
          <circle cx="100" cy="56" r="53" className="fill-paper stroke-[#e0cfa4]" strokeWidth="2" />
          <circle cx="100" cy="56" r="37" className="stroke-[#eadcb8]" strokeWidth="2" />
          <g className="stroke-[#c9b483]" strokeWidth="4">
            <path d="M19 18v17a8 8 0 0 0 16 0V18M27 18v76" />
            <path d="M176 94V18c-8 5-12 19-12 34v6h12" />
          </g>
        </svg>
        <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={96} height={96} className="absolute left-1/2 top-1/2 w-[29%] -translate-x-1/2 -translate-y-1/2 rounded-full" />
      </div>
      <span className="px-2 text-center text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-muted sm:text-[0.7rem] sm:tracking-[0.2em] @max-[9.5rem]/photo:text-[0.5625rem] @max-[9.5rem]/photo:tracking-[0.04em]">{labels.photoSoon}</span>
    </div>
  );
}
