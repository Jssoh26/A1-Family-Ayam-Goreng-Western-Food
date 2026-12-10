// Opening-hours helpers (Singapore time). Pure functions.
import type { OpeningHours } from "./public-data";
import { sgParts } from "./periods";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function to12h(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hh}:${String(m).padStart(2, "0")}${suffix}` : `${hh}${suffix}`;
}

export function hoursForDay(hours: OpeningHours[], day: number): string {
  const slots = hours.filter((h) => h.day === day);
  if (!slots.length) return "Hours not confirmed";
  if (slots.every((s) => s.closed)) return "Closed";
  return slots.filter((s) => !s.closed).map((s) => `${to12h(s.open)} – ${to12h(s.close)}`).join(", ");
}

export function formatHoursToday(hours: OpeningHours[], note: string | null, now = new Date()): string {
  if (!hours.length) return note ?? "Opening hours to be confirmed";
  const { dow } = sgParts(now);
  return `Today: ${hoursForDay(hours, dow)}${note ? ` · ${note}` : ""}`;
}

/** Is the outlet open at this moment? null when hours are unknown. */
export function isOpenNow(hours: OpeningHours[], now = new Date()): boolean | null {
  if (!hours.length) return null;
  const sg = new Date(now.getTime() + 8 * 3600_000);
  const dow = (sg.getUTCDay() + 6) % 7;
  const mins = sg.getUTCHours() * 60 + sg.getUTCMinutes();
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return hours.some((h) => h.day === dow && !h.closed && mins >= toMin(h.open) && mins < toMin(h.close));
}

/** Google Maps directions link: the verified Maps URL, else coordinates, else the address. */
export const directionsUrl = (o: { latitude: number | null; longitude: number | null; addressLine: string; postalCode: string; googleMapsUrl: string | null }) =>
  o.googleMapsUrl ??
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(o.latitude && o.longitude ? `${o.latitude},${o.longitude}` : `${o.addressLine} Singapore ${o.postalCode}`)}`;
