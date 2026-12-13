import "server-only";
import { unstable_cache } from "next/cache";
import { db, type Sql } from "./db";
import { logError } from "./log";
import { parseSgDate, sgDateString, sgMidnight, sgParts, type Granularity } from "./periods";
import { TAGS } from "./settings";

// Dish popularity: ONE set of rules, used by the homepage, the public menu
// and Admin > Menu, all computed from app.menu_item_opens (see dish-opens.ts).
//
// - Score: qualifying dish opens in the period.
// - Ties: more distinct visits first, then the most recent open, then name.
// - Public ranking period: the last 30 days in Singapore time (today and the
//   29 days before it), so it follows current interest.
// - To be shown publicly as popular, a dish needs at least MIN_OPENS opens
//   from at least MIN_VISITS different visits in that period (one person
//   alone can't make a dish "popular"; zero-click dishes are never ranked),
//   and must be published, available and in an active category.
// - Main dishes and side dishes are ranked separately (category "course").

export const PUBLIC_WINDOW_DAYS = 30;
export const MIN_OPENS = 3;
export const MIN_VISITS = 2;
export const HOME_SLOTS = 6;
const DAY = 86_400_000;

export type Course = "main" | "side" | "drink";
export const COURSE_LABEL: Record<Course, string> = { main: "Main dish", side: "Side dish", drink: "Drink" };

export interface DishStat {
  id: string; slug: string; name: string; nameZh: string | null; status: string;
  isAvailable: boolean; isFeatured: boolean; displayOrder: number;
  categoryId: string; categoryName: string; categoryOrder: number; categoryActive: boolean; course: Course; rankByPopularity: boolean;
  opens: number; visits: number; lastOpened: Date | null;
}

/** The ranking order. Same everywhere. */
export function compareDishes(a: Pick<DishStat, "opens" | "visits" | "lastOpened" | "name">, b: typeof a): number {
  return b.opens - a.opens || b.visits - a.visits
    || (b.lastOpened?.getTime() ?? 0) - (a.lastOpened?.getTime() ?? 0) || a.name.localeCompare(b.name);
}

/** May this dish be shown to customers as popular (enough real data, and orderable)? */
export function isPubliclyRankable(d: DishStat): boolean {
  return d.status === "published" && d.isAvailable && d.categoryActive && d.opens >= MIN_OPENS && d.visits >= MIN_VISITS;
}

/** Ranks 1..n within each group, by compareDishes. Dishes with no opens get no rank. */
export function rankWithin<T extends DishStat>(rows: T[], group: (d: T) => string, eligible: (d: T) => boolean = (d) => d.opens > 0): Map<string, number> {
  const groups = new Map<string, T[]>();
  for (const r of rows) if (eligible(r)) groups.set(group(r), [...(groups.get(group(r)) ?? []), r]);
  const ranks = new Map<string, number>();
  for (const list of groups.values()) list.sort(compareDishes).forEach((d, i) => ranks.set(d.id, i + 1));
  return ranks;
}

/** Per-dish opens and distinct visits in [start, end). Archived dishes only when asked. */
export async function dishStats(sql: Sql, start: Date | null, end: Date, opts: { includeArchived?: boolean } = {}): Promise<DishStat[]> {
  const from = start ?? new Date("2000-01-01T00:00:00Z");
  const rows = await sql`
    select m.id, m.slug, m.name, m.name_zh, m.status, m.is_available, m.is_featured, m.display_order,
           c.id as category_id, c.name as category_name, c.display_order as category_order, c.is_active as category_active,
           c.course, c.rank_by_popularity,
           coalesce(s.opens, 0)::int as opens, coalesce(s.visits, 0)::int as visits, s.last_opened
      from app.menu_items m
      join app.menu_categories c on c.id = m.category_id
      left join (
        select menu_item_id, count(*) as opens, count(distinct visitor_hash) as visits, max(opened_at) as last_opened
          from app.menu_item_opens
         where opened_at >= ${from} and opened_at < ${end} and menu_item_id is not null
         group by menu_item_id) s on s.menu_item_id = m.id
     where ${opts.includeArchived ?? false} or m.status <> 'archived'`;
  return rows.map((r) => ({
    id: r.id as string, slug: r.slug as string, name: r.name as string, nameZh: r.name_zh as string | null, status: r.status as string,
    isAvailable: r.is_available as boolean, isFeatured: r.is_featured as boolean, displayOrder: r.display_order as number,
    categoryId: r.category_id as string, categoryName: r.category_name as string, categoryOrder: r.category_order as number,
    categoryActive: r.category_active as boolean, course: r.course as Course, rankByPopularity: r.rank_by_popularity as boolean,
    opens: r.opens as number, visits: r.visits as number, lastOpened: (r.last_opened as Date | null) ?? null,
  }));
}

/** Start of "the last N days" in Singapore time: midnight N-1 days before today. */
export function lastDaysStart(days: number, now = new Date()): Date {
  const { y, m, d } = sgParts(now);
  return new Date(sgMidnight(y, m, d).getTime() - (days - 1) * DAY);
}

export interface PublicPopularity {
  /** Up to six main dishes that qualify, best first. */
  home: { id: string; rank: number }[];
  /** Rank of qualifying dishes within their category, for categories set to list by popularity. */
  categoryRanks: Record<string, number>;
  rankedCategoryIds: string[];
}

const EMPTY: PublicPopularity = { home: [], categoryRanks: {}, rankedCategoryIds: [] };

/** Pure: the public rankings from a set of stats (exported for tests). */
export function publicRankings(stats: DishStat[]): PublicPopularity {
  const ok = stats.filter(isPubliclyRankable);
  const home = ok.filter((d) => d.course === "main").sort(compareDishes).slice(0, HOME_SLOTS).map((d, i) => ({ id: d.id, rank: i + 1 }));
  const rankedCategoryIds = [...new Set(stats.filter((d) => d.rankByPopularity && d.categoryActive).map((d) => d.categoryId))];
  const ranks = rankWithin(ok.filter((d) => d.rankByPopularity), (d) => d.categoryId, () => true);
  return { home, categoryRanks: Object.fromEntries(ranks), rankedCategoryIds };
}

/**
 * Public rankings for the last 30 days. Cached for 10 minutes (and refreshed
 * when the menu changes), so the homepage never waits on the calculation.
 * Never throws: if anything goes wrong the site shows Chef’s Picks instead.
 */
export const getPublicPopularity = unstable_cache(
  async (): Promise<PublicPopularity> => {
    try {
      const now = new Date();
      return publicRankings(await dishStats(db(), lastDaysStart(PUBLIC_WINDOW_DAYS, now), now));
    } catch (err) {
      logError("popularity.public_failed", err);
      return EMPTY;
    }
  },
  ["public-popularity"],
  { tags: [TAGS.menu, "popularity"], revalidate: 600 },
);

// ---------------------------------------------------------------------------
// Admin reporting periods (Singapore time). "Last N days" includes today.
// ---------------------------------------------------------------------------

export const POP_PERIODS = ["today", "7d", "30d", "90d", "all", "custom"] as const;
export type PopPeriodKey = (typeof POP_PERIODS)[number];
export const POP_PERIOD_LABEL: Record<PopPeriodKey, string> = {
  today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", all: "All time", custom: "Custom range",
};

export interface PopPeriod {
  key: PopPeriodKey; label: string; start: Date | null; end: Date;
  previous: { start: Date; end: Date } | null; granularity: Granularity; from?: string; to?: string;
}

export function resolvePopPeriod(key: string | undefined, custom: { from?: string; to?: string } = {}, now = new Date()): PopPeriod {
  const k: PopPeriodKey = (POP_PERIODS as readonly string[]).includes(key ?? "") ? (key as PopPeriodKey) : "30d";
  const { y, m, d } = sgParts(now);
  const tomorrow = new Date(sgMidnight(y, m, d).getTime() + DAY);
  const days = (n: number): PopPeriod => {
    const start = lastDaysStart(n, now);
    return { key: k, label: POP_PERIOD_LABEL[k], start, end: tomorrow, granularity: "day",
      previous: { start: new Date(start.getTime() - n * DAY), end: start } };
  };
  switch (k) {
    case "today": return days(1);
    case "7d": return days(7);
    case "30d": return days(30);
    case "90d": return { ...days(90), granularity: "week" };
    case "all": return { key: k, label: POP_PERIOD_LABEL.all, start: null, end: tomorrow, previous: null, granularity: "month" };
    case "custom": {
      const from = custom.from ? parseSgDate(custom.from) : null;
      const to = custom.to ? parseSgDate(custom.to) : null;
      const start = from ?? lastDaysStart(30, now);
      let end = to ? new Date(to.getTime() + DAY) : tomorrow;
      if (end <= start) end = new Date(start.getTime() + DAY);
      const span = end.getTime() - start.getTime();
      const g: Granularity = span / DAY <= 62 ? "day" : span / DAY <= 400 ? "week" : "month";
      return { key: k, label: `${sgDateString(start)} to ${sgDateString(new Date(end.getTime() - DAY))}`, start, end, granularity: g,
        previous: { start: new Date(start.getTime() - span), end: start }, from: sgDateString(start), to: sgDateString(new Date(end.getTime() - DAY)) };
    }
  }
}

/** Opens per day/week/month (Singapore time) in [start, end), optionally for one dish, category or course. */
export async function opensTrend(sql: Sql, p: Pick<PopPeriod, "start" | "end" | "granularity">, filter: { itemId?: string | null; categoryId?: string | null; course?: Course | null } = {}) {
  let start = p.start;
  if (!start) {
    const [first] = await sql`select min(opened_at) as t from app.menu_item_opens`;
    start = (first?.t as Date | null) ?? lastDaysStart(30);
  }
  const g = p.granularity;
  const rows = await sql`
    with b as (
      select generate_series(date_trunc(${g}, ${start}::timestamptz at time zone 'Asia/Singapore'),
                             date_trunc(${g}, (${p.end}::timestamptz - interval '1 second') at time zone 'Asia/Singapore'),
                             ('1 ' || ${g})::interval) as b),
    o as (
      -- Grouped by each dish's CURRENT category, like the tables (opens of a
      -- deleted dish keep the course recorded when they happened).
      select date_trunc(${g}, o.opened_at at time zone 'Asia/Singapore') as b, coalesce(c.course, o.course) as course
        from app.menu_item_opens o
        left join app.menu_items m on m.id = o.menu_item_id
        left join app.menu_categories c on c.id = m.category_id
       where o.opened_at >= ${start} and o.opened_at < ${p.end}
         and (${filter.itemId ?? null}::uuid is null or o.menu_item_id = ${filter.itemId ?? null}::uuid)
         and (${filter.categoryId ?? null}::uuid is null or m.category_id = ${filter.categoryId ?? null}::uuid)
         and (${filter.course ?? null}::text is null or coalesce(c.course, o.course) = ${filter.course ?? null}::text))
    select to_char(b.b, 'YYYY-MM-DD') as bucket,
           count(o.b) filter (where o.course = 'main')::int as main,
           count(o.b) filter (where o.course = 'side')::int as side,
           count(o.b)::int as total
      from b left join o on o.b = b.b
     group by b.b order by b.b limit 400`;
  return rows.map((r) => ({ bucket: r.bucket as string, main: r.main as number, side: r.side as number, total: r.total as number }));
}
