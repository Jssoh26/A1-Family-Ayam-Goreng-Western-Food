// Reporting periods in Singapore business time (UTC+8, no daylight saving).
// Boundaries are returned as UTC instants: [start, end).

export const SG_OFFSET_MS = 8 * 3600_000;
export const PERIOD_KEYS = [
  "today", "yesterday", "this_week", "last_week", "this_month", "last_month",
  "this_year", "last_year", "lifetime", "custom",
] as const;
export type PeriodKey = (typeof PERIOD_KEYS)[number];
export type Granularity = "day" | "week" | "month" | "year";

export interface Period {
  key: PeriodKey;
  label: string;
  start: Date | null; // null = beginning of records (lifetime)
  end: Date;          // exclusive
  previous: { start: Date; end: Date; label: string } | null;
  granularity: Granularity;
}

const LABELS: Record<PeriodKey, string> = {
  today: "Today", yesterday: "Yesterday", this_week: "This week", last_week: "Last week",
  this_month: "This month", last_month: "Last month", this_year: "This year", last_year: "Last year",
  lifetime: "Lifetime", custom: "Custom range",
};

/** SG calendar date parts of an instant. */
export function sgParts(d: Date) {
  const s = new Date(d.getTime() + SG_OFFSET_MS);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), d: s.getUTCDate(), dow: (s.getUTCDay() + 6) % 7 /* Mon=0 */ };
}

/** UTC instant of SG midnight for the given SG calendar date (handles overflow). */
export function sgMidnight(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d) - SG_OFFSET_MS);
}

/** "YYYY-MM-DD" in SG time. */
export function sgDateString(d: Date): string {
  const p = sgParts(d);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

export function parseSgDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const date = sgMidnight(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return sgDateString(date) === s ? date : null;
}

const DAY = 86_400_000;

export function resolvePeriod(key: PeriodKey, now = new Date(), custom?: { from?: string; to?: string }): Period {
  const { y, m, d, dow } = sgParts(now);
  const today = sgMidnight(y, m, d);
  const mk = (start: Date, end: Date, prevStart: Date, prevEnd: Date, prevLabel: string, g: Granularity): Period => ({
    key, label: LABELS[key], start, end, previous: { start: prevStart, end: prevEnd, label: prevLabel }, granularity: g,
  });
  switch (key) {
    case "today":
      return mk(today, new Date(today.getTime() + DAY), new Date(today.getTime() - DAY), today, "yesterday", "day");
    case "yesterday": {
      const s = new Date(today.getTime() - DAY);
      return mk(s, today, new Date(s.getTime() - DAY), s, "the day before", "day");
    }
    case "this_week": {
      const s = new Date(today.getTime() - dow * DAY);
      return mk(s, new Date(s.getTime() + 7 * DAY), new Date(s.getTime() - 7 * DAY), s, "last week", "day");
    }
    case "last_week": {
      const thisWeek = new Date(today.getTime() - dow * DAY);
      const s = new Date(thisWeek.getTime() - 7 * DAY);
      return mk(s, thisWeek, new Date(s.getTime() - 7 * DAY), s, "the week before", "day");
    }
    case "this_month":
      return mk(sgMidnight(y, m, 1), sgMidnight(y, m + 1, 1), sgMidnight(y, m - 1, 1), sgMidnight(y, m, 1), "last month", "day");
    case "last_month":
      return mk(sgMidnight(y, m - 1, 1), sgMidnight(y, m, 1), sgMidnight(y, m - 2, 1), sgMidnight(y, m - 1, 1), "the month before", "day");
    case "this_year":
      return mk(sgMidnight(y, 0, 1), sgMidnight(y + 1, 0, 1), sgMidnight(y - 1, 0, 1), sgMidnight(y, 0, 1), "last year", "month");
    case "last_year":
      return mk(sgMidnight(y - 1, 0, 1), sgMidnight(y, 0, 1), sgMidnight(y - 2, 0, 1), sgMidnight(y - 1, 0, 1), "the year before", "month");
    case "lifetime":
      return { key, label: LABELS[key], start: null, end: new Date(today.getTime() + DAY), previous: null, granularity: "month" };
    case "custom": {
      const from = custom?.from ? parseSgDate(custom.from) : null;
      const toStart = custom?.to ? parseSgDate(custom.to) : null;
      const start = from ?? today;
      let end = toStart ? new Date(toStart.getTime() + DAY) : new Date(today.getTime() + DAY);
      if (end <= start) end = new Date(start.getTime() + DAY);
      const span = end.getTime() - start.getTime();
      const days = span / DAY;
      const g: Granularity = days <= 62 ? "day" : days <= 400 ? "week" : "month";
      return {
        key, label: `${sgDateString(start)} → ${sgDateString(new Date(end.getTime() - DAY))}`, start, end,
        previous: { start: new Date(start.getTime() - span), end: start, label: "the previous period of equal length" },
        granularity: g,
      };
    }
  }
}

export function isPeriodKey(v: unknown): v is PeriodKey {
  return typeof v === "string" && (PERIOD_KEYS as readonly string[]).includes(v);
}
