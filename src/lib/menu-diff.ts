// Pure comparison of a menu read from a screenshot with the menu in our database,
// for one outlet. No I/O, so it can be unit-tested. Prices are integer cents.

import { toCents, type Cents } from "./money";

export interface ExtractedDish { name: string; category: string | null; price: string | null; description: string | null; confidence: number }
export interface ExistingDish {
  id: string; name: string; status: "draft" | "published" | "archived";
  /** The price customers pay at this outlet now: the outlet price, else the standard price. */
  effectivePrice: Cents | null;
  /** Whether the item is currently offered at this outlet. */
  availableHere: boolean;
}

export type DiffKind = "new" | "updated" | "unchanged" | "removed";
export interface DiffLine {
  kind: DiffKind;
  extracted: (ExtractedDish & { priceCents: Cents | null }) | null;
  itemId: string | null;
  itemName: string | null;
  currentPrice: Cents | null;
  /** Why the line got its kind, for reviewers. */
  note: string | null;
}

/** Lower-case, "&"→"and", "w/"→"with", punctuation removed, spaces collapsed. */
export function normalizeName(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ").replace(/\bw\/\s*/g, "with ")
    .replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function bigrams(s: string): string[] {
  const t = s.replace(/ /g, "");
  return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2));
}

/** Sørensen–Dice similarity on character bigrams (0–1). */
export function similarity(a: string, b: string): number {
  const x = bigrams(normalizeName(a)), y = bigrams(normalizeName(b));
  if (!x.length || !y.length) return normalizeName(a) === normalizeName(b) ? 1 : 0;
  const counts = new Map<string, number>();
  for (const g of x) counts.set(g, (counts.get(g) ?? 0) + 1);
  let hits = 0;
  for (const g of y) { const n = counts.get(g) ?? 0; if (n > 0) { hits++; counts.set(g, n - 1); } }
  return (2 * hits) / (x.length + y.length);
}

export const FUZZY_THRESHOLD = 0.85;

/** "7.50" → 750; anything unreadable → null (never guessed). */
export function priceToCents(p: string | null): Cents | null {
  if (p === null) return null;
  try { const c = toCents(p); return c >= 0 && c < 100_000 ? c : null; } catch { return null; }
}

/**
 * Matches each extracted dish to at most one existing item (exact normalised
 * name first, then a close fuzzy match), then classifies:
 *  - new:       no match
 *  - updated:   matched, a price is shown and it differs, or the item isn't offered here now
 *  - unchanged: matched and the same price (or no price shown)
 *  - removed:   a published item offered here that the screenshot doesn't list
 */
export function diffMenu(extracted: ExtractedDish[], existing: ExistingDish[]): { lines: DiffLine[]; duplicates: string[] } {
  const candidates = existing.filter((e) => e.status !== "archived");
  const byName = new Map<string, ExistingDish>();
  for (const e of candidates) if (!byName.has(normalizeName(e.name))) byName.set(normalizeName(e.name), e);
  const used = new Set<string>();
  const seen = new Set<string>();
  const duplicates: string[] = [];
  const lines: DiffLine[] = [];

  for (const d of extracted) {
    const key = normalizeName(d.name);
    if (!key) continue;
    if (seen.has(key)) { duplicates.push(d.name); continue; }
    seen.add(key);
    const priceCents = priceToCents(d.price);
    const ex = { ...d, priceCents };
    let match = byName.get(key);
    let note: string | null = null;
    if (match && used.has(match.id)) match = undefined;
    if (!match) {
      const scored = candidates.filter((c) => !used.has(c.id)).map((c) => ({ c, s: similarity(d.name, c.name) })).sort((a, b) => b.s - a.s);
      if (scored[0] && scored[0].s >= FUZZY_THRESHOLD && (!scored[1] || scored[1].s < scored[0].s)) {
        match = scored[0].c;
        note = `Matched by similar name ("${match.name}"). Check it's the same dish.`;
      }
    }
    if (!match) { lines.push({ kind: "new", extracted: ex, itemId: null, itemName: null, currentPrice: null, note: priceCents === null && d.price ? `Couldn't read the price "${d.price}".` : null }); continue; }
    used.add(match.id);
    const base = { extracted: ex, itemId: match.id, itemName: match.name, currentPrice: match.effectivePrice };
    if (!match.availableHere) lines.push({ ...base, kind: "updated", note: [note, "Currently marked unavailable at this outlet."].filter(Boolean).join(" ") });
    else if (priceCents === null) lines.push({ ...base, kind: "unchanged", note: [note, "No price shown, so the price is left as it is."].filter(Boolean).join(" ") });
    else if (priceCents !== match.effectivePrice) lines.push({ ...base, kind: "updated", note });
    else lines.push({ ...base, kind: "unchanged", note });
  }

  for (const e of candidates) {
    if (used.has(e.id) || e.status !== "published" || !e.availableHere) continue;
    lines.push({ kind: "removed", extracted: null, itemId: e.id, itemName: e.name, currentPrice: e.effectivePrice, note: "On our menu for this outlet, but not in the screenshot. It may simply be outside the part you captured." });
  }
  return { lines, duplicates };
}
