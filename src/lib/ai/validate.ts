// Deterministic checks on an AI extraction. Pure — unit tested.
// Produces warnings shown on the review screen; never "fixes" numbers.
import { multiplyCents, toCents, toCentsOrNull } from "../money";
import type { Extraction } from "./schema";

export interface ValidationWarning {
  field: string;
  severity: "error" | "warning" | "info";
  message: string;
}

const LOW_CONFIDENCE = 0.7;

function amountOk(v: string | null): boolean {
  if (v === null) return true;
  try {
    toCents(v);
    return true;
  } catch {
    return false;
  }
}

export function validateExtraction(x: Extraction, now = new Date()): ValidationWarning[] {
  const w: ValidationWarning[] = [];
  const push = (field: string, severity: ValidationWarning["severity"], message: string) => w.push({ field, severity, message });

  if (!x.transaction_date) push("transaction_date", "error", "Date is missing — enter it before approving.");
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(x.transaction_date) || Number.isNaN(Date.parse(x.transaction_date))) {
    push("transaction_date", "error", "Date is not a valid YYYY-MM-DD date.");
  } else {
    const d = new Date(`${x.transaction_date}T00:00:00+08:00`);
    if (d.getTime() > now.getTime() + 86_400_000) push("transaction_date", "error", "Date is in the future.");
    if (d.getUTCFullYear() < 2000) push("transaction_date", "warning", "Date is before the business was registered (2000).");
  }
  if (x.transaction_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.transaction_time)) push("transaction_time", "warning", "Time is not in HH:MM format.");

  for (const f of ["subtotal", "discount_total", "tax_total", "total_amount"] as const) {
    if (!amountOk(x[f])) push(f, "error", `${f.replace("_", " ")} is not a valid amount.`);
  }
  if (x.total_amount === null) push("total_amount", "error", "Total amount is missing.");
  if (x.currency && !/^(SGD|S\$|\$)$/i.test(x.currency.trim())) push("currency", "warning", `Currency "${x.currency}" is not SGD.`);

  if (x.line_items.length === 0) push("line_items", "warning", "No line items were found.");
  let sum = 0;
  let sumComplete = true;
  x.line_items.forEach((li, i) => {
    const f = `line_items[${i}]`;
    if (!amountOk(li.unit_price) || !amountOk(li.line_total) || !amountOk(li.unit_cost)) push(f, "error", `Line ${i + 1}: invalid amount.`);
    let q: number | null = null;
    if (li.quantity !== null) {
      q = Number(li.quantity);
      if (!Number.isFinite(q) || q <= 0 || q > 10000) push(f, "error", `Line ${i + 1}: invalid quantity.`);
    }
    try {
      const unit = toCentsOrNull(li.unit_price);
      const total = toCentsOrNull(li.line_total);
      if (unit !== null && total !== null && q !== null && Number.isFinite(q) && q > 0) {
        if (Math.abs(multiplyCents(unit, li.quantity!) - total) > 1) push(f, "warning", `Line ${i + 1}: quantity × unit price doesn't equal the line total.`);
      }
      if (total !== null) sum += total;
      else sumComplete = false;
    } catch {
      sumComplete = false;
    }
    if (li.confidence < LOW_CONFIDENCE) push(f, "warning", `Line ${i + 1} is hard to read (confidence ${Math.round(li.confidence * 100)}%).`);
    if (li.unit_cost === null && (x.document_type === "sales_receipt" || x.document_type === "sales_report")) {
      push(f, "info", `Line ${i + 1}: no cost on the document — the menu's historical cost will be used if available.`);
    }
  });
  try {
    const subtotal = toCentsOrNull(x.subtotal);
    const total = toCentsOrNull(x.total_amount);
    const discount = toCentsOrNull(x.discount_total) ?? 0;
    if (sumComplete && x.line_items.length > 0) {
      const ref = subtotal ?? (total !== null ? total + discount : null);
      if (ref !== null && Math.abs(ref - sum) > 1) push("line_items", "warning", `Line totals add up to $${(sum / 100).toFixed(2)}, which doesn't match the document.`);
    }
    if (subtotal !== null && total !== null && Math.abs(subtotal - discount - total) > 1 && toCentsOrNull(x.tax_total) === null) {
      push("total_amount", "warning", "Subtotal minus discount doesn't equal the total.");
    }
  } catch {
    /* invalid amounts already reported */
  }
  for (const [k, v] of Object.entries(x.field_confidence)) {
    if (v < LOW_CONFIDENCE) push(k, "warning", `Low confidence reading ${k.replace("_", " ")} (${Math.round(v * 100)}%).`);
  }
  for (const issue of x.issues.slice(0, 10)) push("document", "info", `Reader note: ${issue.slice(0, 300)}`);
  return w;
}

/** Stable fingerprint used to detect the same transaction entered twice. */
export function transactionFingerprint(parts: { date: string; total: string; reference?: string | null; outletId?: string | null }): string {
  const ref = (parts.reference ?? "").replace(/\s+/g, "").toUpperCase();
  return [parts.date, toCents(parts.total), ref, parts.outletId ?? ""].join("|");
}
