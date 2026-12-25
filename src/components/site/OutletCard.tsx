import { ClockIcon, PhoneIcon, PinIcon } from "./Icons";
import { TrackedLink } from "./Track";
import { button } from "../ui/styles";
import { dailySummary, directionsUrl, fmtSlot, formatHoursToday, holidaysWithoutHours, hoursForDay, outletStatus, upcomingExceptions, type PublicHoliday } from "@/lib/hours";
import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import type { PublicOutlet } from "@/lib/public-data";
import { OutletStatusBadge, ShowOnMapButton, type StatusLabels } from "./OutletStatus";

export { outletAddress } from "@/lib/outlet-view";



/** Full outlet card: status, notices, address, hours (with exceptions) and actions. */
export async function OutletCard({ o, headingLevel = 2, holidays = [], onMap = false }: { o: PublicOutlet; headingLevel?: 2 | 3; holidays?: PublicHoliday[]; onMap?: boolean }) {
  const { t, intl } = await getI18n();
  const tx = t.hours;
  const STATUS: StatusLabels = t.status;
  const fmtDate = (iso: string) =>
    new Date(`${iso}T12:00:00+08:00`).toLocaleDateString(intl, { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Singapore" });
  const initial = outletStatus(o, holidays);
  const phSoon = o.temporarilyClosed ? [] : holidaysWithoutHours(o.exceptions, holidays);
  const summary = dailySummary(o.openingHours, tx);
  const changes = upcomingExceptions(o.exceptions);
  const today = formatHoursToday(o.openingHours, null, new Date(), o.exceptions, false, tx);
  const summaryToday = summary ? fmt(tx.today, { hours: summary === tx.closed ? tx.closed : hoursForDay(o.openingHours, 0, tx) }) : null;
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="flex h-full flex-col rounded-[var(--radius-card)] bg-paper p-6 shadow-[var(--shadow-card)] ring-1 ring-black/5 sm:p-7" id={o.slug}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <H className="font-display text-[1.375rem] leading-tight font-bold text-balance text-charcoal sm:text-2xl">{o.name}</H>
          {o.coffeeshopName && <p className="font-semibold text-chili-deep">{o.coffeeshopName}</p>}
        </div>
        <OutletStatusBadge outlet={{ openingHours: o.openingHours, exceptions: o.exceptions, temporarilyClosed: o.temporarilyClosed }} holidays={holidays} initial={initial} labels={STATUS} />
      </div>

      {o.temporarilyClosed && (
        <p className="mt-4 rounded-xl bg-chili/10 px-4 py-3 text-sm font-semibold text-chili-deep">
          {o.closedUntil ? fmt(t.outlet.tempClosedUntil, { date: fmtDate(o.closedUntil) }) : t.outlet.tempClosed}
        </p>
      )}
      {o.notice && <p className="mt-4 rounded-xl bg-yolk/25 px-4 py-3 text-sm text-ink">{o.notice}</p>}
      {phSoon.length > 0 && (
        <p className="mt-4 rounded-xl bg-yolk/25 px-4 py-3 text-sm text-ink">
          <span className="font-semibold">{phSoon.length > 1 ? t.outlet.publicHolidays : t.outlet.publicHoliday} </span>
          {phSoon.slice(0, 3).map((h) => `${fmtDate(h.date)} (${h.name})`).join(", ")}. {t.outlet.holidayNote}
        </p>
      )}

      <address className="mt-4 flex gap-2 not-italic text-ink">
        <PinIcon className="mt-0.5 size-5 shrink-0 text-muted" />
        <span translate="no">{o.addressLine}{o.unitNo ? `, ${o.unitNo}` : ""}<br />Singapore {o.postalCode}</span>
      </address>

      {o.openingHours.length > 0 ? (
        summary ? (
          <p className="mt-3 flex gap-2 text-ink"><ClockIcon className="mt-0.5 size-5 shrink-0 text-muted" />
            <span><span className="font-semibold">{summary}</span>
              {!o.temporarilyClosed && today !== summaryToday && <span className="block text-sm font-semibold text-chili-deep">{today}</span>}</span>
          </p>
        ) : (
          <table className="mt-4 w-full text-sm">
            <caption className="sr-only">{fmt(t.outlet.hoursFor, { name: o.name })}</caption>
            <tbody>
              {tx.days.map((d, i) => (
                <tr key={d} className="border-b border-line/60 last:border-0">
                  <th scope="row" className="py-1.5 pr-4 text-left font-medium text-muted">{d}</th>
                  <td className="py-1.5 text-right">{hoursForDay(o.openingHours, i, tx)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : (
        <p className="mt-3 flex gap-2 text-muted"><ClockIcon className="size-5 shrink-0" /> {tx.toBeConfirmed}</p>
      )}
      {o.hoursNote && <p className="mt-2 text-sm text-muted">{o.hoursNote}</p>}

      {changes.length > 0 && (
        <div className="mt-4 rounded-xl border border-line px-4 py-3 text-sm">
          <p className="font-semibold">{t.outlet.changedHours}</p>
          <ul className="mt-1 space-y-0.5 text-muted">
            {changes.slice(0, 5).map((e) => (
              <li key={e.date}><span className="font-medium text-ink">{fmtDate(e.date)}</span>: {e.closed || !e.open || !e.close ? tx.closed : fmtSlot(e.open, e.close, tx)}{e.note ? ` (${e.note})` : ""}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-6">
        <TrackedLink event="directions_click" data={{ outletId: o.id }} href={directionsUrl(o)} className={button("primary", "sm")}>{t.outlet.getDirections}</TrackedLink>
        {onMap && o.latitude !== null && o.longitude !== null && <ShowOnMapButton id={o.id} label={t.outlet.showOnMap} className={button("outline", "sm")} />}
        {o.phone && (
          <TrackedLink event="call_click" data={{ outletId: o.id }} href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className={button("outline", "sm")}>
            <PhoneIcon className="size-4" /> {o.phone}
          </TrackedLink>
        )}
        {o.googleBusinessUrl && (
          <TrackedLink event="outlet_select" data={{ outletId: o.id }} href={o.googleBusinessUrl} className={button("ghost", "sm")}>{t.outlet.googleReviews}</TrackedLink>
        )}
      </div>
    </article>
  );
}
