"use client";
import { useId, useMemo, useState } from "react";

// Lightweight SVG charts (no chart library). Rules followed (dataviz skill):
// one y-axis, 2px lines, thin rounded bars anchored to the baseline,
// recessive grid, crosshair tooltip, legend for ≥2 series, table view.
export const SERIES = ["#257de0", "#f47230"] as const; // validated categorical pair (light mode)

const fmtMoney = (c: number) => `$${(c / 100).toLocaleString("en-SG", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const fmtMoneyExact = (c: number) => `$${(c / 100).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function niceMax(v: number) {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export interface Series { name: string; values: (number | null)[] }

/** Time series in cents. `labels` are bucket labels (e.g. 2026-12-01). */
export function LineChart({ title, labels, series, height = 240, format = "money" }: { title: string; labels: string[]; series: Series[]; height?: number; format?: "money" | "count" }) {
  const axisFmt = format === "money" ? fmtMoney : (v: number) => Math.round(v).toLocaleString("en-SG");
  const valFmt = format === "money" ? fmtMoneyExact : (v: number) => v.toLocaleString("en-SG");
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const W = 720, H = height, L = 56, R = 12, T = 12, B = 28;
  const max = useMemo(() => (format === "count" ? Math.max(4, niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))))) : niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))))), [series, format]);
  const n = labels.length;
  const x = (i: number) => L + (n <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = Math.max(1, Math.ceil(n / 8));
  const path = (vals: (number | null)[]) => {
    let d = "";
    vals.forEach((v, i) => {
      if (v === null) return;
      d += `${d && vals[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    return d;
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = n <= 1 ? 0 : Math.round(((px - L) / (W - L - R)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  return (
    <figure className="w-full">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{title}</span>
        {series.length > 1 && (
          <span className="flex gap-4 text-xs text-muted">
            {series.map((s, i) => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 rounded" style={{ background: SERIES[i] }} aria-hidden />{s.name}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-none" role="img" aria-labelledby={`${id}-t`}
          onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <title id={`${id}-t`}>{title}</title>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e8dcc2" strokeWidth={1} />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#6e6458">{axisFmt(t)}</text>
            </g>
          ))}
          {labels.map((l, i) => (i % step === 0 || i === n - 1 ? (
            <text key={l} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="#6e6458">{l.slice(5) || l}</text>
          ) : null))}
          {series.map((s, i) => (
            <path key={s.name} d={path(s.values)} fill="none" stroke={SERIES[i]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {n === 1 && series.map((s, i) => s.values[0] !== null && <circle key={s.name} cx={x(0)} cy={y(s.values[0]!)} r={4} fill={SERIES[i]} />)}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#1d1a16" strokeOpacity={0.35} strokeWidth={1} />
              {series.map((s, i) => s.values[hover] !== null && (
                <circle key={s.name} cx={x(hover)} cy={y(s.values[hover]!)} r={4.5} fill={SERIES[i]} stroke="#fff" strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute top-2 rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg"
            style={{ left: `${Math.min(75, (x(hover) / W) * 100)}%` }}>
            <p className="mb-1 text-muted">{labels[hover]}</p>
            {series.map((s, i) => (
              <p key={s.name} className="flex items-center gap-2">
                <span className="inline-block h-0.5 w-3" style={{ background: SERIES[i] }} aria-hidden />
                <strong className="text-ink">{s.values[hover] === null ? "Incomplete" : valFmt(s.values[hover]!)}</strong>
                <span className="text-muted">{s.name}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted">Show as table</summary>
        <div className="table-wrap mt-2 max-h-64 overflow-y-auto" role="region" tabIndex={0} aria-label={`${title}, as a table`}>
          <table className="w-full">
            <thead><tr><th className="py-1 text-left">Period</th>{series.map((s) => <th key={s.name} className="py-1 text-right">{s.name}</th>)}</tr></thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={l} className="border-t border-line/60">
                  <td className="py-1">{l}</td>
                  {series.map((s) => <td key={s.name} className="py-1 text-right tabular-nums">{s.values[i] === null ? "Incomplete" : valFmt(s.values[i]!)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Ranked horizontal bars. The label + value text doubles as the table view. */
export function BarList({ title, rows, format = "money", emptyText = "No data for this period." }: {
  title: string; rows: { label: string; value: number; note?: string }[]; format?: "money" | "count"; emptyText?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const fmt = (v: number) => (format === "money" ? fmtMoneyExact(v) : v.toLocaleString("en-SG"));
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold text-ink">{title}</figcaption>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} className="group" tabIndex={0} title={`${r.label}: ${fmt(r.value)}${r.note ? ` · ${r.note}` : ""}`}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate text-ink">{r.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">{fmt(r.value)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-cream-deep/70">
                <div className="h-2 rounded-full transition-[filter] group-hover:brightness-110 group-focus:brightness-110" style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: SERIES[0] }} />
              </div>
              {r.note && <p className="mt-0.5 text-xs text-muted">{r.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
