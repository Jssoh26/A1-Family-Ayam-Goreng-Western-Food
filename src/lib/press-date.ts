/** Formats a publication date at the precision it was verified to (never invents a day or month). */
export type DatePrecision = "day" | "month" | "year";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function formatPressDate(iso: string | null, precision: DatePrecision): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (precision === "year") return String(y);
  if (precision === "month") return `${MONTHS[m - 1]} ${y}`;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Builds a date + precision from separate year/month/day inputs. Returns an error string for impossible dates. */
export function pressDateFromParts(year: number | null, month: number | null, day: number | null): { date: string | null; precision: DatePrecision } | { error: string } {
  if (year === null) {
    if (month !== null || day !== null) return { error: "Enter the year as well." };
    return { date: null, precision: "year" };
  }
  if (day !== null && month === null) return { error: "Enter the month as well as the day." };
  const mm = month ?? 1, dd = day ?? 1;
  const dt = new Date(Date.UTC(year, mm - 1, dd));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== mm - 1 || dt.getUTCDate() !== dd) return { error: "That date doesn't exist." };
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${year}-${pad(mm)}-${pad(dd)}`, precision: day !== null ? "day" : month !== null ? "month" : "year" };
}

/** `/brand/...` files ship with the site; anything else is a storage path served by /media. */
export const mediaSrc = (p: string) => (p.startsWith("/") ? p : `/media/${p}`);
