// Opening-hours helpers (Singapore time). Pure functions.
//
// A slot whose closing time is earlier than (or equal to) its opening time runs
// past midnight: { open: "10:00", close: "00:30" } is open from 10am until
// 12:30am the next day. Per-date exceptions (public holidays, special
// occasions) replace the weekly hours for that date.
import type { OpeningHours } from "./public-data";
import { sgParts } from "./periods";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface HourException { date: string; closed: boolean; open: string | null; close: string | null; note: string | null }

export function to12h(t: string): string {
  const [h, m] = t.split(":").map(Number);
  if (h === 0 && m === 0) return "midnight";
  const suffix = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hh}:${String(m).padStart(2, "0")}${suffix}` : `${hh}${suffix}`;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** True when the slot closes after midnight (on the following day). */
export const isOvernight = (open: string, close: string) => toMin(close) <= toMin(open);

const fmtSlot = (open: string, close: string) => `${to12h(open)} – ${to12h(close)}`;

export function hoursForDay(hours: OpeningHours[], day: number): string {
  const slots = hours.filter((h) => h.day === day);
  if (!slots.length) return "Hours not confirmed";
  if (slots.every((s) => s.closed)) return "Closed";
  return slots.filter((s) => !s.closed).map((s) => fmtSlot(s.open, s.close)).join(", ");
}

/** Compact weekly summary, e.g. "Daily 10am – 12:30am", or null when days differ. */
export function dailySummary(hours: OpeningHours[]): string | null {
  if (hours.length === 0) return null;
  const per = DAY_NAMES.map((_, i) => hoursForDay(hours, i));
  return per.every((p) => p === per[0]) && per[0] !== "Hours not confirmed" ? (per[0] === "Closed" ? "Closed" : `Daily ${per[0]}`) : null;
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
export function formatHoursToday(hours: OpeningHours[], note: string | null, now = new Date(), exceptions: HourException[] = [], temporarilyClosed = false): string {
  if (temporarilyClosed) return "Temporarily closed";
  const day = sgDay(now);
  const ex = exceptions.find((e) => e.date === day.iso);
  if (ex) {
    const t = ex.closed || !ex.open || !ex.close ? "Closed" : fmtSlot(ex.open, ex.close);
    return `Today: ${t}${ex.note ? ` (${ex.note})` : ""}`;
  }
  if (!hours.length) return note ?? "Opening hours to be confirmed";
  return `Today: ${hoursForDay(hours, day.dow)}${note ? ` · ${note}` : ""}`;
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
