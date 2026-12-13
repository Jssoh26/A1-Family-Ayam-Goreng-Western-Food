// Opening-hours helpers (Singapore time). Pure functions.
//
// A slot whose closing time is earlier than (or equal to) its opening time runs
// past midnight: { open: "10:00", close: "00:30" } is open from 10am until
// 12:30am the next day. Per-date exceptions (public holidays, special
// occasions) replace the weekly hours for that date.
import type { OpeningHours } from "./public-data";
import { sgParts } from "./periods";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Wording for hours in one language (see src/i18n/messages). English by default. */
export interface HoursText { days: string[]; daily: string; today: string; closed: string; notConfirmed: string; tempClosed: string; toBeConfirmed: string; midnight: string }
export const HOURS_EN: HoursText = {
  days: DAY_NAMES, daily: "Daily {hours}", today: "Today: {hours}", closed: "Closed", notConfirmed: "Hours not confirmed",
  tempClosed: "Temporarily closed", toBeConfirmed: "Opening hours to be confirmed", midnight: "midnight",
};
const fill = (tpl: string, hours: string) => tpl.replace("{hours}", hours);

export interface HourException { date: string; closed: boolean; open: string | null; close: string | null; note: string | null }

export function to12h(t: string, tx: HoursText = HOURS_EN): string {
  const [h, m] = t.split(":").map(Number);
  if (h === 0 && m === 0) return tx.midnight;
  const suffix = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hh}:${String(m).padStart(2, "0")}${suffix}` : `${hh}${suffix}`;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** True when the slot closes after midnight (on the following day). */
export const isOvernight = (open: string, close: string) => toMin(close) <= toMin(open);

export const fmtSlot = (open: string, close: string, tx: HoursText = HOURS_EN) => `${to12h(open, tx)} – ${to12h(close, tx)}`;

export function hoursForDay(hours: OpeningHours[], day: number, tx: HoursText = HOURS_EN): string {
  const slots = hours.filter((h) => h.day === day);
  if (!slots.length) return tx.notConfirmed;
  if (slots.every((s) => s.closed)) return tx.closed;
  return slots.filter((s) => !s.closed).map((s) => fmtSlot(s.open, s.close, tx)).join(", ");
}

/** Compact weekly summary, e.g. "Daily 10am – 12:30am", or null when days differ. */
export function dailySummary(hours: OpeningHours[], tx: HoursText = HOURS_EN): string | null {
  if (hours.length === 0) return null;
  const per = DAY_NAMES.map((_, i) => hoursForDay(hours, i, tx));
  return per.every((p) => p === per[0]) && per[0] !== tx.notConfirmed ? (per[0] === tx.closed ? tx.closed : fill(tx.daily, per[0])) : null;
}

/** SG calendar date (YYYY-MM-DD) and Mon=0 weekday, `offsetDays` from `now`. */
function sgDay(now: Date, offsetDays = 0) {
  const p = sgParts(new Date(now.getTime() + offsetDays * 86_400_000));
  return { iso: `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`, dow: p.dow };
}

/** Open slots for one SG date: the exception for that date if any, else the weekly hours. */
function slotsFor(hours: OpeningHours[], exceptions: HourException[], day: { iso: string; dow: number }) {
  const ex = exceptions.find((e) => e.date === day.iso);
  if (ex) return ex.closed || !ex.open || !ex.close ? [] : [{ open: ex.open, close: ex.close }];
  return hours.filter((h) => h.day === day.dow && !h.closed && h.open && h.close).map((h) => ({ open: h.open, close: h.close }));
}

/**
 * Is the outlet open at this moment? null when hours are unknown.
 * Considers yesterday's slots that run past midnight, date exceptions, and a temporary closure.
 */
export function isOpenNow(hours: OpeningHours[], now = new Date(), exceptions: HourException[] = [], temporarilyClosed = false): boolean | null {
  if (temporarilyClosed) return false;
  if (!hours.length && !exceptions.length) return null;
  const sg = new Date(now.getTime() + 8 * 3600_000);
  const mins = sg.getUTCHours() * 60 + sg.getUTCMinutes();
  const today = slotsFor(hours, exceptions, sgDay(now));
  const yesterday = slotsFor(hours, exceptions, sgDay(now, -1));
  const openToday = today.some((s) => (isOvernight(s.open, s.close) ? mins >= toMin(s.open) : mins >= toMin(s.open) && mins < toMin(s.close)));
  const spillover = yesterday.some((s) => isOvernight(s.open, s.close) && mins < toMin(s.close));
  return openToday || spillover;
}

/** "Today: …" line for cards. Uses today's exception when there is one. */
export function formatHoursToday(hours: OpeningHours[], note: string | null, now = new Date(), exceptions: HourException[] = [], temporarilyClosed = false, tx: HoursText = HOURS_EN): string {
  if (temporarilyClosed) return tx.tempClosed;
  const day = sgDay(now);
  const ex = exceptions.find((e) => e.date === day.iso);
  if (ex) {
    const t = ex.closed || !ex.open || !ex.close ? tx.closed : fmtSlot(ex.open, ex.close, tx);
    return `${fill(tx.today, t)}${ex.note ? ` (${ex.note})` : ""}`;
  }
  if (!hours.length) return note ?? tx.toBeConfirmed;
  return `${fill(tx.today, hoursForDay(hours, day.dow, tx))}${note ? ` · ${note}` : ""}`;
}

/** Exceptions from today onwards (SG), soonest first. */
export function upcomingExceptions(exceptions: HourException[], now = new Date(), days = 60): HourException[] {
  const from = sgDay(now).iso, to = sgDay(now, days).iso;
  return exceptions.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date));
}

/** Google Maps directions link: the verified Maps URL, else coordinates, else the address. */
export const directionsUrl = (o: { latitude: number | null; longitude: number | null; addressLine: string; postalCode: string; googleMapsUrl: string | null }) =>
  o.googleMapsUrl ??
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(o.latitude && o.longitude ? `${o.latitude},${o.longitude}` : `${o.addressLine} Singapore ${o.postalCode}`)}`;

export interface PublicHoliday { date: string; name: string }
/** What the website says about an outlet right now. */
export type OutletState = "open" | "closed" | "temporarily_closed" | "hours_may_differ" | "unknown";

/**
 * Live status in Singapore time. Like isOpenNow, but honest about public holidays:
 * on a listed holiday for which the outlet has no hours of its own, it answers
 * "hours_may_differ" instead of guessing from the normal weekly hours. The same
 * applies just after midnight while a holiday's late-night slot would still run.
 */
export function outletStatus(
  o: { openingHours: OpeningHours[]; exceptions: HourException[]; temporarilyClosed: boolean },
  holidays: PublicHoliday[] = [],
  now = new Date(),
): OutletState {
  if (o.temporarilyClosed) return "temporarily_closed";
  if (!o.openingHours.length && !o.exceptions.length) return "unknown";
  const sg = new Date(now.getTime() + 8 * 3600_000);
  const mins = sg.getUTCHours() * 60 + sg.getUTCMinutes();
  const today = sgDay(now), yesterday = sgDay(now, -1);
  const unsure = (d: { iso: string }) => holidays.some((h) => h.date === d.iso) && !o.exceptions.some((e) => e.date === d.iso);
  // Still inside yesterday's slot that runs past midnight (e.g. 10am – 12:30am)?
  const spill = slotsFor(o.openingHours, o.exceptions, yesterday).some((s) => isOvernight(s.open, s.close) && mins < toMin(s.close));
  if (spill) return unsure(yesterday) ? "hours_may_differ" : "open";
  if (unsure(today)) return "hours_may_differ";
  const open = slotsFor(o.openingHours, o.exceptions, today)
    .some((s) => (isOvernight(s.open, s.close) ? mins >= toMin(s.open) : mins >= toMin(s.open) && mins < toMin(s.close)));
  return open ? "open" : "closed";
}

/** Upcoming public holidays (today onwards, within `days`) that the outlet has no hours of its own for. */
export function holidaysWithoutHours(exceptions: HourException[], holidays: PublicHoliday[], now = new Date(), days = 14): PublicHoliday[] {
  const from = sgDay(now).iso, to = sgDay(now, days).iso;
  return holidays.filter((h) => h.date >= from && h.date <= to && !exceptions.some((e) => e.date === h.date)).sort((a, b) => a.date.localeCompare(b.date));
}
