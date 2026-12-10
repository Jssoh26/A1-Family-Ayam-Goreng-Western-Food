// Display formatting in Singapore time (server and client safe).
const dt = new Intl.DateTimeFormat("en-SG", { timeZone: "Asia/Singapore", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const d = new Intl.DateTimeFormat("en-SG", { timeZone: "Asia/Singapore", day: "2-digit", month: "short", year: "numeric" });

export const fmtDateTime = (v: Date | string | null | undefined) => (v ? dt.format(new Date(v)) : "—");
export const fmtDate = (v: Date | string | null | undefined) => (v ? d.format(new Date(v)) : "—");

/** Value for <input type="datetime-local"> in SG time. */
export function toSgLocalInput(v: Date | string | null | undefined): string {
  if (!v) return "";
  const t = new Date(new Date(v).getTime() + 8 * 3600_000);
  return t.toISOString().slice(0, 16);
}

/** Parse <input type="datetime-local"> (SG wall time) → UTC Date, or null. */
export function fromSgLocalInput(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 8 * 3600_000;
  return Number.isNaN(ms) ? null : new Date(ms);
}
