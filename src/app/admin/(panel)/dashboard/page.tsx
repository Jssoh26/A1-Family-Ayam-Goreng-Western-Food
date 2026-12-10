import Link from "next/link";
import { BarList, LineChart } from "@/components/admin/Charts";
import { PageHeader, Panel, Stat } from "@/components/admin/Page";
import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { Badge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions, periodFromParams, type SP } from "@/lib/admin-query";
import { categoryPerformance, financeSummary, financeTrend, itemPerformance, paymentBreakdown, salesByOutlet } from "@/lib/finance";
import { changePct } from "@/lib/finance-calc";
import { formatSGD } from "@/lib/money";

export const metadata = { title: "Dashboard" };

function Delta({ cur, prev, label, invert = false }: { cur: number | null; prev: number | null; label: string; invert?: boolean }) {
  const c = changePct(cur, prev);
  if (c === null) return <span>No comparison vs {label}</span>;
  const good = invert ? c < 0 : c > 0;
  return (
    <span>
      <span className={good ? "font-semibold text-leaf-deep" : c === 0 ? "" : "font-semibold text-danger"}>
        {c > 0 ? "▲" : c < 0 ? "▼" : "■"} {Math.abs(c)}%
      </span>{" "}
      vs {label}
    </span>
  );
}

const money = (v: number | null) => (v === null ? "Incomplete data" : formatSGD(v));
const pct = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}%`);

export default async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("dashboard.view");
  const finance = s.permissions.has("finance.view");
  const sp = await searchParams;
  const { key, from, to, outlet, period } = periodFromParams(sp);
  const range = { start: period.start, end: period.end };
  const [outlets, cur, prev, trend, byOutlet, best, worst, cats, pays] = await Promise.all([
    outletOptions(),
    financeSummary(range, outlet),
    period.previous ? financeSummary(period.previous, outlet) : Promise.resolve(null),
    financeTrend(range, outlet, period.granularity),
    salesByOutlet(range),
    itemPerformance(range, outlet, "best", 8),
    itemPerformance(range, outlet, "worst", 8),
    categoryPerformance(range, outlet),
    paymentBreakdown(range, outlet),
  ]);
  const prevLabel = period.previous?.label ?? "";

  return (
    <>
      <PageHeader title="Dashboard" description={<>Showing <strong>{period.label}</strong>{outlet ? " for one outlet" : " for all outlets"}. All figures in SGD, Singapore time.</>}
        actions={s.permissions.has("sales.create") ? <Link href="/admin/sales/new" className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Record a sale</Link> : null} />
      <PeriodFilter period={key} from={from} to={to} outlet={outlet ?? undefined} outlets={outlets} />

      {!cur.hasData && (
        <Panel className="mb-6">
          <p className="text-sm text-muted">No sales or expenses are recorded for this period yet. Figures appear here as soon as sales are entered or receipts are approved — nothing is estimated.</p>
        </Panel>
      )}
      {finance && cur.warnings.length > 0 && (
        <div role="note" className="mb-6 space-y-1 rounded-2xl border border-yolk-deep/60 bg-yolk/15 p-4 text-sm">
          {cur.warnings.map((w) => <p key={w}>⚠ {w}</p>)}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue" value={formatSGD(cur.revenue)} sub={<Delta cur={cur.revenue} prev={prev?.revenue ?? null} label={prevLabel} />} />
        <Stat label="Transactions" value={cur.txnCount.toLocaleString("en-SG")} sub={<Delta cur={cur.txnCount} prev={prev?.txnCount ?? null} label={prevLabel} />} />
        <Stat label="Average transaction" value={cur.averageTransaction === null ? "—" : formatSGD(cur.averageTransaction)} sub="Total paid ÷ transactions" />
        <Stat label="Refunds" value={cur.refundsCount} sub={`Adjustments: ${formatSGD(cur.adjustments)}`} />
        {finance && (
          <>
            <Stat label="Cost of goods sold" value={money(cur.cogs)} warn={cur.cogs === null}
              sub={cur.cogs === null ? `Known so far: ${formatSGD(cur.cogsPartial)}` : "From item cost snapshots"} />
            <Stat label="Gross profit" value={money(cur.grossProfit)} warn={cur.grossProfit === null} sub={`Margin ${pct(cur.grossMargin)}`} />
            <Stat label="Operating expenses" value={formatSGD(cur.operatingExpenses)} sub={<Delta cur={cur.operatingExpenses} prev={prev?.operatingExpenses ?? null} label={prevLabel} invert />} />
            <Stat label="Net profit" value={money(cur.netProfit)} warn={cur.netProfit === null} sub={`Margin ${pct(cur.netMargin)}`} />
          </>
        )}
      </div>

      {finance && (cur.directCostPurchases > 0 || cur.capitalExpenses > 0) && (
        <p className="mt-3 text-xs text-muted">
          Ingredient &amp; packaging purchases this period: {formatSGD(cur.directCostPurchases)} · Equipment (capital, excluded from profit): {formatSGD(cur.capitalExpenses)}
        </p>
      )}

      <Panel className="mt-6">
        <LineChart
          title={`Revenue${finance ? " and operating expenses" : ""} by ${period.granularity}`}
          labels={trend.map((t) => t.bucket)}
          series={[
            { name: "Revenue", values: trend.map((t) => t.revenue) },
            ...(finance ? [{ name: "Operating expenses", values: trend.map((t) => t.expenses) }] : []),
          ]}
        />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel><BarList title="Revenue by outlet" rows={byOutlet.map((o) => ({ label: o.name, value: o.revenue, note: `${o.txns} transactions` }))} /></Panel>
        <Panel><BarList title="Revenue by category" rows={cats.map((c) => ({ label: c.name, value: c.revenue, note: `${c.qty} sold` }))} /></Panel>
        <Panel><BarList title="Best-selling items (by revenue)" rows={best.map((i) => ({ label: i.name, value: i.revenue, note: `${i.qty} sold${finance ? ` · profit ${i.profit === null ? "incomplete" : formatSGD(i.profit)}` : ""}` }))} /></Panel>
        <Panel><BarList title="Lowest-selling items that sold (by revenue)" rows={worst.map((i) => ({ label: i.name, value: i.revenue, note: `${i.qty} sold` }))} /></Panel>
        <Panel><BarList title="Payment methods" rows={pays.map((p) => ({ label: p.name, value: p.amount, note: `${p.txns} transactions` }))} /></Panel>
        {finance && (
          <Panel title="How these numbers are calculated">
            <ul className="space-y-1.5 text-sm text-muted">
              <li><strong className="text-ink">Revenue</strong> = completed sales after discounts, excluding GST collected, plus refunds/corrections (refunds are negative).</li>
              <li><strong className="text-ink">Gross profit</strong> = Revenue − Cost of goods sold.</li>
              <li><strong className="text-ink">Net profit</strong> = Gross profit − Operating expenses (equipment purchases excluded).</li>
              <li><strong className="text-ink">Margin</strong> = Profit ÷ Revenue × 100.</li>
              <li>If any sale lacks an item cost, profit shows <Badge tone="yellow">Incomplete data</Badge> rather than an understated figure.</li>
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
