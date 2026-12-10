// Money is handled as integer cents in JS and numeric(12,2) in Postgres.
// Never use floating-point arithmetic on currency amounts.

export type Cents = number;

/** Parses "12.30", "12.3", 12.3, "-1.05" into integer cents. Throws on invalid input. */
export function toCents(value: string | number | null | undefined): Cents {
  if (value === null || value === undefined || value === "") throw new Error("Missing amount");
  let s = typeof value === "number" ? value.toFixed(2) : value.trim().replace(/^S?\$/, "");
  // Thousands separators are only accepted in correct positions ("1,234.50"):
  // a misread like "17,00.5" must fail rather than become $1,700.50.
  if (s.includes(",")) {
    if (!/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) throw new Error(`Invalid amount: ${value}`);
    s = s.replace(/,/g, "");
  }
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new Error(`Invalid amount: ${value}`);
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new Error("Amount too large");
  return m[1] ? -cents : cents;
}

export const toCentsOrNull = (v: string | number | null | undefined): Cents | null =>
  v === null || v === undefined || v === "" ? null : toCents(v);

/** Cents → "12.30" (for SQL numeric parameters). */
export function fromCents(c: Cents): string {
  const neg = c < 0;
  const a = Math.abs(c);
  return `${neg ? "-" : ""}${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`;
}

/** quantity (up to 2dp) × unit price in cents, rounded half-up to the cent — matches SQL round(q*p, 2). */
export function multiplyCents(unitCents: Cents, quantity: number | string): Cents {
  const q = toCents(quantity); // quantity in hundredths
  const product = unitCents * q; // in 1/10000 of a dollar
  const sign = product < 0 ? -1 : 1;
  return sign * Math.floor((Math.abs(product) + 50) / 100);
}

const fmt = new Intl.NumberFormat("en-SG", { style: "currency", currency: "SGD", minimumFractionDigits: 2 });

export function formatSGD(v: Cents | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const c = typeof v === "string" ? toCents(v) : v;
  return fmt.format(c / 100);
}

/** Percentage with one decimal, or null when the denominator is zero. */
export function percent(numerator: Cents, denominator: Cents): number | null {
  if (denominator === 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}
