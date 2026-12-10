import { ClockIcon, PhoneIcon, PinIcon } from "@/components/site/Icons";
import { OutletMap } from "@/components/site/OutletMap";
import { SectionHeading } from "@/components/site/SectionHeading";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { DAY_NAMES, directionsUrl, hoursForDay, isOpenNow } from "@/lib/hours";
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
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? null;
  const pins = outlets.filter((o) => o.latitude !== null && o.longitude !== null).map((o) => ({ id: o.id, name: o.name, lat: o.latitude!, lng: o.longitude!, directionsUrl: directionsUrl(o) }));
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
          <div className="mt-10"><OutletMap pins={pins} apiKey={apiKey} /></div>
          <ul className="mt-8 grid gap-6 md:grid-cols-2">
            {outlets.map((o) => {
              const open = isOpenNow(o.openingHours);
              return (
                <li key={o.id} id={o.slug} className="rounded-[var(--radius-card)] bg-paper p-6 shadow-[var(--shadow-card)] sm:p-8">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold">{o.name}</h2>
                      {o.coffeeshopName && <p className="font-semibold text-chili">{o.coffeeshopName}</p>}
                    </div>
                    {open !== null && (
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${open ? "bg-leaf/15 text-leaf-deep" : "bg-charcoal/10 text-ink"}`}>{open ? "Open now" : "Closed now"}</span>
                    )}
                  </div>
                  <address className="mt-4 flex gap-2 not-italic text-ink">
                    <PinIcon className="mt-0.5 size-5 shrink-0 text-muted" />
                    <span>{o.addressLine}{o.unitNo ? `, ${o.unitNo}` : ""}<br />Singapore {o.postalCode}</span>
                  </address>
                  {o.openingHours.length > 0 ? (
                    <table className="mt-4 w-full text-sm">
                      <caption className="sr-only">Opening hours for {o.name}</caption>
                      <tbody>
                        {DAY_NAMES.map((d, i) => (
                          <tr key={d} className="border-b border-line/60 last:border-0">
                            <th scope="row" className="py-1.5 pr-4 text-left font-medium text-muted">{d}</th>
                            <td className="py-1.5 text-right">{hoursForDay(o.openingHours, i)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="mt-4 flex gap-2 text-muted"><ClockIcon className="size-5 shrink-0" /> Opening hours to be confirmed</p>
                  )}
                  {o.hoursNote && <p className="mt-2 text-xs text-muted">{o.hoursNote}</p>}
                  <div className="mt-6 flex flex-wrap gap-2">
                    <TrackedLink event="directions_click" data={{ outletId: o.id }} href={directionsUrl(o)} className={button("primary", "sm")}>Directions</TrackedLink>
                    {o.phone && (
                      <TrackedLink event="call_click" data={{ outletId: o.id }} href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className={button("outline", "sm")}>
                        <PhoneIcon className="size-4" /> {o.phone}
                      </TrackedLink>
                    )}
                    {o.googleBusinessUrl && (
                      <TrackedLink event="outlet_select" data={{ outletId: o.id }} href={o.googleBusinessUrl} className={button("ghost", "sm")}>Google reviews &amp; photos</TrackedLink>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-xs text-muted">Maps and directions are provided by Google Maps, a third-party service subject to Google&apos;s terms and privacy policy.</p>
        </>
      )}
    </div>
  );
}
