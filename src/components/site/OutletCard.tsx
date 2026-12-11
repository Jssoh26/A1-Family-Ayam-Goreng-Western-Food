import { ClockIcon, PhoneIcon, PinIcon } from "./Icons";
import { TrackedLink } from "./Track";
import { button } from "../ui/styles";
import { DAY_NAMES, dailySummary, directionsUrl, formatHoursToday, hoursForDay, isOpenNow, upcomingExceptions, to12h } from "@/lib/hours";
import type { PublicOutlet } from "@/lib/public-data";

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00+08:00`).toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Singapore" });

export const outletAddress = (o: PublicOutlet) => `${o.addressLine}${o.unitNo ? `, ${o.unitNo}` : ""}, Singapore ${o.postalCode}`;

/** Full outlet card: status, notices, address, hours (with exceptions) and actions. */
export function OutletCard({ o, headingLevel = 2 }: { o: PublicOutlet; headingLevel?: 2 | 3 }) {
  const open = isOpenNow(o.openingHours, new Date(), o.exceptions, o.temporarilyClosed);
  const summary = dailySummary(o.openingHours);
  const changes = upcomingExceptions(o.exceptions);
  const today = formatHoursToday(o.openingHours, null, new Date(), o.exceptions);
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="flex h-full flex-col rounded-[var(--radius-card)] bg-paper p-6 shadow-[var(--shadow-card)] ring-1 ring-black/5 sm:p-7" id={o.slug}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <H className="font-display text-2xl font-bold text-charcoal">{o.name}</H>
          {o.coffeeshopName && <p className="font-semibold text-chili">{o.coffeeshopName}</p>}
        </div>
        {open !== null && (
          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${open ? "bg-leaf/15 text-leaf-deep" : "bg-charcoal/10 text-ink"}`}>
            <span aria-hidden className={`size-2 rounded-full ${open ? "bg-leaf" : "bg-muted"}`} />
            {o.temporarilyClosed ? "Temporarily closed" : open ? "Open now" : "Closed now"}
          </span>
        )}
      </div>

      {o.temporarilyClosed && (
        <p className="mt-4 rounded-xl bg-chili/10 px-4 py-3 text-sm font-semibold text-chili">
          This outlet is temporarily closed{o.closedUntil ? ` until ${fmtDate(o.closedUntil)}` : ""}.
        </p>
      )}
      {o.notice && <p className="mt-4 rounded-xl bg-yolk/25 px-4 py-3 text-sm text-ink">{o.notice}</p>}

      <address className="mt-4 flex gap-2 not-italic text-ink">
        <PinIcon className="mt-0.5 size-5 shrink-0 text-muted" />
        <span>{o.addressLine}{o.unitNo ? `, ${o.unitNo}` : ""}<br />Singapore {o.postalCode}</span>
      </address>

      {o.openingHours.length > 0 ? (
        summary ? (
          <p className="mt-3 flex gap-2 text-ink"><ClockIcon className="mt-0.5 size-5 shrink-0 text-muted" />
            <span><span className="font-semibold">{summary}</span>
              {!o.temporarilyClosed && today !== `Today: ${summary.replace(/^Daily /, "")}` && <span className="block text-sm font-semibold text-chili">{today}</span>}</span>
          </p>
        ) : (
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
        )
      ) : (
        <p className="mt-3 flex gap-2 text-muted"><ClockIcon className="size-5 shrink-0" /> Opening hours to be confirmed</p>
      )}
      {o.hoursNote && <p className="mt-2 text-sm text-muted">{o.hoursNote}</p>}

      {changes.length > 0 && (
        <div className="mt-4 rounded-xl border border-line px-4 py-3 text-sm">
          <p className="font-semibold">Changed hours</p>
          <ul className="mt-1 space-y-0.5 text-muted">
            {changes.slice(0, 5).map((e) => (
              <li key={e.date}><span className="font-medium text-ink">{fmtDate(e.date)}</span>: {e.closed || !e.open || !e.close ? "Closed" : `${to12h(e.open)} – ${to12h(e.close)}`}{e.note ? ` (${e.note})` : ""}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-6">
        <TrackedLink event="directions_click" data={{ outletId: o.id }} href={directionsUrl(o)} className={button("primary", "sm")}>Get directions</TrackedLink>
        {o.phone && (
          <TrackedLink event="call_click" data={{ outletId: o.id }} href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className={button("outline", "sm")}>
            <PhoneIcon className="size-4" /> {o.phone}
          </TrackedLink>
        )}
        {o.googleBusinessUrl && (
          <TrackedLink event="outlet_select" data={{ outletId: o.id }} href={o.googleBusinessUrl} className={button("ghost", "sm")}>Google reviews &amp; photos</TrackedLink>
        )}
      </div>
    </article>
  );
}
