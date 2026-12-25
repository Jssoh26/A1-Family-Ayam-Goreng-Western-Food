import Link from "next/link";
import { BarList, LineChart } from "@/components/admin/Charts";
import { Panel, Stat } from "@/components/admin/Page";
import type { SP } from "@/lib/admin-query";
import { compareDishes, MIN_OPENS, MIN_VISITS, PUBLIC_WINDOW_DAYS, type Course, type DishStat, type PopPeriod } from "@/lib/popularity";

/** Summary, top-10 charts (main and side dishes separately) and the trend, for the list's filters. */
export function PopularityPanel({ period, stats, trend, course, categoryName, sp, homeCount }: {
  period: PopPeriod; stats: DishStat[]; trend: { bucket: string; main: number; side: number; total: number }[];
  course: Course | null; categoryName: string | null; sp: SP; homeCount: number;
}) {
  const opens = stats.reduce((n, d) => n + d.opens, 0);
  const withOpens = stats.filter((d) => d.opens > 0).length;
  const top = (c: Course) => stats.filter((d) => d.course === c && d.opens > 0).sort(compareDishes).slice(0, 10)
    .map((d) => ({ label: d.status === "published" ? d.name : `${d.name} (${d.status})`, value: d.opens, note: `${d.visits} visit${d.visits === 1 ? "" : "s"}` }));
  const scope = categoryName ? ` in ${categoryName}` : "";
  const sortHref = (dir: "desc" | "asc") => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") q.set(k, v);
    q.set("sort", "opens"); q.set("dir", dir);
    return `/admin/menu?${q}`;
  };
  const series = course === "side" ? [{ name: "Side dishes", values: trend.map((r) => r.side) }]
    : course ? [{ name: "Dish opens", values: trend.map((r) => r.total) }]
    : [{ name: "Main dishes", values: trend.map((r) => r.main) }, { name: "Side dishes", values: trend.map((r) => r.side) }];
  return (
    <details open className="mb-6 rounded-2xl border border-line/70 bg-cream/40 p-4 sm:p-5">
      <summary className="cursor-pointer text-base font-semibold text-ink">Popularity: {period.label.toLowerCase()}{scope}</summary>
      <p className="mt-2 text-sm text-muted">
        A <strong>dish open</strong> is a website visitor (who accepted analytics) opening a dish&apos;s page. Repeat opens of the same dish in the
        same visit within 30 minutes, staff and admins who are signed in, and bots are not counted. <strong>Visits</strong> counts different
        browser visits, so you can tell one keen visitor from broad interest. Opens show interest, not sales.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Dish opens" value={opens.toLocaleString("en-SG")} sub={period.label} />
        <Stat label="Dishes opened" value={`${withOpens} of ${stats.length}`} sub="at least once" />
        <Stat label="On the homepage" value={`${homeCount} of 6`} sub={`ranked from the last ${PUBLIC_WINDOW_DAYS} days`} />
        <Stat label="Sort the list" value={<span className="flex flex-wrap gap-x-3 text-sm">
          <Link className="inline-flex min-h-6 items-center text-leaf-deep underline pointer-coarse:min-h-11" href={sortHref("desc")}>Most opened</Link>
          <Link className="inline-flex min-h-6 items-center text-leaf-deep underline pointer-coarse:min-h-11" href={sortHref("asc")}>Least opened</Link></span>} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {course !== "side" && course !== "drink" && (
          <Panel><BarList format="count" title={`Most-opened main dishes${scope} (top 10)`} rows={top("main")} emptyText="No main dish was opened in this period." /></Panel>
        )}
        {course !== "main" && course !== "drink" && (
          <Panel><BarList format="count" title={`Most-opened side dishes${scope} (top 10)`} rows={top("side")} emptyText="No side dish was opened in this period." /></Panel>
        )}
      </div>
      <Panel className="mt-4">
        {opens === 0 ? <p className="text-sm text-muted">No dish opens recorded{scope} in this period, so there is no trend to show yet.</p>
          : <LineChart format="count" title={`Dish opens by ${period.granularity}${scope}`} labels={trend.map((r) => r.bucket)} series={series} />}
      </Panel>
      <p className="mt-3 text-xs text-muted">
        The homepage shows the six most-opened <em>main</em> dishes of the last {PUBLIC_WINDOW_DAYS} days that are published and available and
        have at least {MIN_OPENS} opens from at least {MIN_VISITS} different visits; Chef’s Picks (dishes marked in the dish form) fill any empty places. Side
        dishes are ranked among themselves on the menu page. Ties go to more visits, then the most recent open.
      </p>
    </details>
  );
}
