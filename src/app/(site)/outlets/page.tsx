import { OutletCard, outletAddress } from "@/components/site/OutletCard";
import { OutletMap } from "@/components/site/OutletMap";
import { Reveal } from "@/components/site/Reveal";
import { SectionHeading } from "@/components/site/SectionHeading";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { dailySummary, directionsUrl, formatHoursToday } from "@/lib/hours";
import { getPublicOutlets } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";

export const metadata = pageMeta({
  title: "Outlets, Opening Hours & Directions",
  description: "Find A1 Family Ayam Goreng & Western Food: stall addresses, opening hours, directions and contact numbers.",
  path: "/outlets",
});

export default async function OutletsPage() {
  const [outlets, info] = await Promise.all([getPublicOutlets(), getPublicBusinessInfo()]);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || null;
  const mapOutlets = outlets.map((o) => ({
    id: o.id, name: o.name, address: outletAddress(o), directionsUrl: directionsUrl(o), lat: o.latitude, lng: o.longitude, embedUrl: o.mapEmbedUrl,
    hours: o.temporarilyClosed ? "Temporarily closed" : (dailySummary(o.openingHours) ?? formatHoursToday(o.openingHours, null, new Date(), o.exceptions)),
  }));
  const hasMap = Boolean(apiKey) || outlets.some((o) => o.mapEmbedUrl);
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <SectionHeading eyebrow="Visit us" title="Outlets & opening hours">
        We&apos;re a neighbourhood coffeeshop stall — no online orders, just good food served fresh at the counter.
      </SectionHeading>

      {outlets.length === 0 ? (
        <div className="mt-10 max-w-2xl rounded-2xl border border-line bg-paper p-8">
          <h2 className="font-display text-2xl font-bold">Outlet details are being confirmed</h2>
          <p className="mt-3 text-muted">
            We&apos;re verifying our current stall address(es), opening hours and contact numbers before listing them here, so you
            won&apos;t make a wasted trip. Please check our social pages for the latest updates.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {info.facebook && <TrackedLink event="social_click" href={info.facebook} className={button("primary", "md")}>Facebook updates</TrackedLink>}
            {info.instagram && <TrackedLink event="social_click" href={info.instagram} className={button("outline", "md")}>Instagram</TrackedLink>}
          </div>
        </div>
      ) : (
        <>
          <div className={`mt-10 grid gap-8 ${hasMap ? "lg:grid-cols-[1.15fr_1fr]" : ""}`}>
            {hasMap && (
              <div className="lg:sticky lg:top-24 lg:self-start">
                <OutletMap outlets={mapOutlets} apiKey={apiKey} />
              </div>
            )}
            <ul className={`grid gap-6 ${hasMap ? "" : "md:grid-cols-2"}`}>
              {outlets.map((o, i) => (
                <Reveal as="li" key={o.id} delay={i * 90}><OutletCard o={o} /></Reveal>
              ))}
            </ul>
          </div>
          {info.hoursDisclaimer && (
            <p className="mt-8 rounded-2xl border border-line bg-paper px-5 py-4 text-sm text-ink">
              <span className="font-semibold">Please note: </span>{info.hoursDisclaimer}
            </p>
          )}
          <p className="mt-4 text-xs text-muted">Maps and directions are provided by Google Maps, a third-party service subject to Google&apos;s terms and privacy policy.</p>
        </>
      )}
    </div>
  );
}
