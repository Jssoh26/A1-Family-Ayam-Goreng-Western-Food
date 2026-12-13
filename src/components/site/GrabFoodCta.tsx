import Image from "next/image";
import { ExternalIcon } from "./Icons";
import { TrackedLink } from "./Track";

export interface GrabLabels {
  heading: string;
  body: string;
  /** "{listing}" is replaced with the outlet name on GrabFood. */
  listing: string;
  button: string;
  newTab: string;
  disclaimer: string;
  logoAlt: string;
}

export const GRAB_LABELS: GrabLabels = {
  heading: "Craving A1 Family at home?",
  body: "Enjoy A1 Family Ayam Goreng & Western Food through GrabFood.",
  listing: "On GrabFood: our {listing} stall.",
  button: "Order on GrabFood",
  newTab: "(opens GrabFood in a new tab)",
  disclaimer: "GrabFood prices may differ from dine-in prices due to delivery and platform charges.",
  logoAlt: "Grab",
};

/** Band above the footer linking to the official GrabFood listing. Hidden when no link is set in Admin → Settings. */
export function GrabFoodCta({ url, listing, l = GRAB_LABELS }: { url: string | null; listing: string | null; l?: GrabLabels }) {
  if (!url) return null;
  return (
    <section aria-labelledby="grabfood-heading" className="border-t border-line/70 bg-cream-deep/60">
      <div className="safe-x mx-auto flex max-w-6xl flex-col gap-6 py-10 sm:py-12 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4 sm:gap-5">
          <span className="mt-1 inline-flex shrink-0 items-center rounded-2xl bg-white px-3 py-2.5 shadow-sm ring-1 ring-line/70">
            <Image src="/brand/partners/grab-logo.webp" alt={l.logoAlt} width={245} height={96} className="h-7 w-auto sm:h-8" />
          </span>
          <div className="min-w-0">
            <h2 id="grabfood-heading" className="font-display text-2xl font-bold text-balance text-charcoal sm:text-3xl">{l.heading}</h2>
            <p className="mt-1.5 text-pretty text-ink">{l.body}</p>
            {listing && (
              <p className="mt-1 text-sm text-muted">
                {l.listing.split("{listing}").map((part, i) => (i === 0 ? part : <span key={i}><span className="whitespace-nowrap">{listing}</span>{part}</span>))}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:max-w-xs md:items-end md:text-right">
          <TrackedLink event="order_click" href={url}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-leaf-deep px-6 font-semibold text-white shadow-[var(--shadow-card)] transition-colors hover:bg-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal">
            {l.button}<ExternalIcon className="size-4" /><span className="sr-only"> {l.newTab}</span>
          </TrackedLink>
          <p className="text-xs text-pretty text-muted">{l.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
