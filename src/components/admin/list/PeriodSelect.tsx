"use client";
import { cx, input } from "@/components/ui/styles";
import { PERIOD_KEYS } from "@/lib/periods";
import { useListNav } from "./ListNav";

const LABELS: Record<string, string> = {
  today: "Today", yesterday: "Yesterday", this_week: "This week", last_week: "Last week", this_month: "This month",
  last_month: "Last month", this_year: "This year", last_year: "Last year", lifetime: "Lifetime", custom: "Custom dates",
};

/** Period (and custom date range) filter for list pages; applies as soon as it changes. */
export function PeriodSelect({ fallback = "this_month" }: { fallback?: string }) {
  const { navigate, params } = useListNav();
  const period = params.get("period") ?? fallback;
  const cls = "block text-xs font-semibold text-muted";
  return (
    <>
      <label className={cls}>Period
        <select value={period} onChange={(e) => navigate({ period: e.target.value === fallback ? null : e.target.value, ...(e.target.value !== "custom" ? { from: null, to: null } : {}) })}
          className={cx(input, "mt-1 py-2 pr-8 font-normal")}>
          {PERIOD_KEYS.map((k) => <option key={k} value={k}>{LABELS[k] ?? k}</option>)}
        </select>
      </label>
      {period === "custom" && (
        <>
          <label className={cls}>From
            <input type="date" defaultValue={params.get("from") ?? ""} onChange={(e) => navigate({ from: e.target.value || null })} className={cx(input, "mt-1 py-2 font-normal")} />
          </label>
          <label className={cls}>To
            <input type="date" defaultValue={params.get("to") ?? ""} onChange={(e) => navigate({ to: e.target.value || null })} className={cx(input, "mt-1 py-2 font-normal")} />
          </label>
        </>
      )}
    </>
  );
}
