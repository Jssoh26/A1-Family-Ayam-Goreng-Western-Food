import { PERIOD_KEYS, type PeriodKey } from "@/lib/periods";
import { button, input } from "@/components/ui/styles";

const LABELS: Record<PeriodKey, string> = {
  today: "Today", yesterday: "Yesterday", this_week: "This week", last_week: "Last week", this_month: "This month",
  last_month: "Last month", this_year: "This year", last_year: "Last year", lifetime: "Lifetime", custom: "Custom…",
};

/** GET form (works without JavaScript); filters sit in one row above the charts. */
export function PeriodFilter({ period, from, to, outlet, outlets, extra }: {
  period: PeriodKey; from?: string; to?: string; outlet?: string; outlets?: { id: string; name: string }[]; extra?: React.ReactNode;
}) {
  return (
    <form method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-line/70 bg-white p-3 shadow-sm">
      <label className="text-xs font-semibold text-muted">Period
        <select name="period" defaultValue={period} className={input + " mt-1 py-2"}>
          {PERIOD_KEYS.map((k) => <option key={k} value={k}>{LABELS[k]}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold text-muted">From (custom)
        <input type="date" name="from" defaultValue={from} className={input + " mt-1 py-2"} />
      </label>
      <label className="text-xs font-semibold text-muted">To (custom)
        <input type="date" name="to" defaultValue={to} className={input + " mt-1 py-2"} />
      </label>
      {outlets && (
        <label className="text-xs font-semibold text-muted">Outlet
          <select name="outlet" defaultValue={outlet ?? ""} className={input + " mt-1 py-2"}>
            <option value="">All outlets</option>
            {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      )}
      {extra}
      <button className={button("primary", "sm")}>Apply</button>
    </form>
  );
}
