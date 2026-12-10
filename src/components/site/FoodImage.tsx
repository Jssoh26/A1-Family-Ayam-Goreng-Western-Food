import Image from "next/image";
import { cx } from "../ui/styles";

/**
 * Shows the dish's uploaded photograph. When none exists we show a branded
 * placeholder that is clearly NOT a food photo (never stock imagery).
 */
export function FoodImage({ image, name, className, sizes = "(max-width: 640px) 100vw, 33vw", priority }: {
  image: { path: string; alt: string; isRealPhoto: boolean } | null; name: string; className?: string; sizes?: string; priority?: boolean;
}) {
  if (image) {
    return (
      <div className={cx("relative overflow-hidden bg-cream-deep", className)}>
        <Image src={`/media/${image.path}`} alt={image.alt || name} fill sizes={sizes} priority={priority} className="object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        {!image.isRealPhoto && (
          <span className="absolute bottom-2 left-2 rounded-full bg-charcoal/80 px-2 py-0.5 text-[0.65rem] font-semibold text-cream">Illustration</span>
        )}
      </div>
    );
  }
  return (
    <div className={cx("relative flex items-center justify-center overflow-hidden bg-charcoal tile-bg", className)} role="img" aria-label={`${name} — photo coming soon`}>
      <div className="absolute inset-0 bg-gradient-to-br from-charcoal/95 via-charcoal/85 to-[#3a2a14]/90" />
      <div className="relative flex flex-col items-center gap-2 px-4 text-center">
        <Image src="/brand/a1-logo-256.webp" alt="" width={64} height={64} className="rounded-full opacity-90 ring-2 ring-yolk/50" />
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-yolk/90">Photo coming soon</span>
      </div>
    </div>
  );
}
