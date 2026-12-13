import { HOURS_EN, dailySummary, directionsUrl, formatHoursToday, outletStatus, type HoursText, type PublicHoliday } from "./hours";
import type { PublicOutlet } from "./public-data";
import type { MapLabels, MapOutlet } from "@/components/site/OutletMap";
import type { Messages } from "@/i18n/messages";

/** Addresses are kept exactly as registered (never translated). */
export const outletAddress = (o: PublicOutlet) => `${o.addressLine}${o.unitNo ? `, ${o.unitNo}` : ""}, Singapore ${o.postalCode}`;

/** Outlets that have a map position, shaped for the map. `detailsHref` is where "More details" goes. */
export function toMapOutlets(outlets: PublicOutlet[], holidays: PublicHoliday[], detailsHref: (o: PublicOutlet) => string, now = new Date(), tx: HoursText = HOURS_EN): MapOutlet[] {
  return outlets
    .filter((o) => o.latitude !== null && o.longitude !== null)
    .map((o) => ({
      id: o.id, slug: o.slug, name: o.name, shortName: o.name, address: outletAddress(o),
      hoursLine: dailySummary(o.openingHours, tx) ?? formatHoursToday(o.openingHours, null, now, o.exceptions, false, tx),
      directionsUrl: directionsUrl(o), detailsHref: detailsHref(o), lat: o.latitude!, lng: o.longitude!,
      openingHours: o.openingHours, exceptions: o.exceptions, temporarilyClosed: o.temporarilyClosed,
      initial: outletStatus(o, holidays, now),
    }));
}

/** Map wording in the page's language. */
export const mapLabels = (t: Messages): MapLabels => ({ ...t.status, ...t.map });
