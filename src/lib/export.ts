// CSV / XLSX helpers. Cells that start with = + - @ (or tab/CR) are prefixed
// with a quote so spreadsheet apps never execute them as formulas.
export type Cell = string | number | null | boolean | Date;

export function neutralize(v: Cell): Cell {
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(v)) return `'${v}`;
  return v;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  const esc = (v: Cell) => {
    const n = neutralize(v);
    if (n === null || n === undefined) return "";
    const s = n instanceof Date ? n.toISOString() : String(n);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}
