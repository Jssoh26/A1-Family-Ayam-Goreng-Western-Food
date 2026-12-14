import Image from "next/image";
import { cx } from "../ui/styles";
import { mediaSrc } from "@/lib/media-src";

/**
 * Shows the dish's photo. Photos not taken of the actual plated dish (for
 * example the stall's menu-board pictures, which say "for illustration purposes
 * only") carry a visible "Illustrative photo" label. When there is no photo we
 * show a branded placeholder that is clearly NOT a food photo.
 */
export interface FoodImageLabels { illustration: string; photoSoon: string; photoSoonAria: string }
const FOOD_EN: FoodImageLabels = { illustration: "Illustrative photo", photoSoon: "Photo coming soon", photoSoonAria: "{name} — photo coming soon" };

export function FoodImage({ image, name, className, sizes = "(max-width: 640px) 100vw, 33vw", priority, labels = FOOD_EN }: {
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
    <div className={cx("relative flex items-center justify-center overflow-hidden bg-charcoal tile-bg", className)} role="img" aria-label={labels.photoSoonAria.replace("{name}", name)}>
      <div className="absolute inset-0 bg-gradient-to-br from-charcoal/95 via-charcoal/85 to-[#3a2a14]/90" />
      <div className="relative flex flex-col items-center gap-2 px-4 text-center">
        <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={64} height={64} className="rounded-full opacity-90 ring-2 ring-yolk/50" />
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-yolk/90">{labels.photoSoon}</span>
      </div>
    </div>
  );
}
