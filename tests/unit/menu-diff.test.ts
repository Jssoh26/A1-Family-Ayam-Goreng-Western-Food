import { describe, expect, it } from "vitest";
import { diffMenu, normalizeName, priceToCents, similarity, type ExistingDish } from "@/lib/menu-diff";

const ex = (name: string, price: string | null, confidence = 0.95) => ({ name, category: null, price, description: null, confidence });
const item = (id: string, name: string, cents: number | null, o: Partial<ExistingDish> = {}): ExistingDish =>
  ({ id, name, status: "published", effectivePrice: cents, availableHere: true, ...o });

describe("normalizeName / similarity / priceToCents", () => {
  it("normalises names and scores similar names", () => {
    expect(normalizeName("Fish & Chips (Large)")).toBe("fish and chips");
    expect(normalizeName("Chicken Chop w/ Fries")).toBe("chicken chop with fries");
    expect(similarity("Chicken Chop", "chicken chop")).toBe(1);
    expect(similarity("Chicken Cutlet", "Chicken Chop")).toBeLessThan(0.85);
    expect(similarity("Ayam Goreng Set", "Ayam Goreng Sets")).toBeGreaterThan(0.85);
  });
  it("reads prices in cents and never guesses", () => {
    expect(priceToCents("7.50")).toBe(750);
    expect(priceToCents("$8")).toBe(800);
    expect(priceToCents("7.5O")).toBeNull();
    expect(priceToCents(null)).toBeNull();
  });
});

describe("diffMenu", () => {
  const existing = [
    item("a", "Chicken Chop", 750),
    item("b", "Fish & Chips", 800),
    item("c", "Ayam Goreng Set", 650),
    item("d", "Lamb Chop", 1200),
    item("e", "Old Dish", 500, { status: "archived" }),
    item("f", "Draft Pasta", 900, { status: "draft", availableHere: false }),
    item("g", "Chicken Wing", 300, { availableHere: false }),
  ];
  const { lines, duplicates } = diffMenu([
    ex("CHICKEN CHOP", "7.50"),        // unchanged
    ex("Fish and Chips", "8.50"),      // updated (exact after normalising & → and)
    ex("Ayam Goreng Sets", null),      // fuzzy match, no price → unchanged
    ex("Spaghetti Bolognese", "8.00"), // new
    ex("Old Dish", "5.00"),            // archived items never match → new
    ex("Chicken Wing", "3.00"),        // offered again here → updated
    ex("Chicken Chop", "9.99"),        // duplicate in the screenshot → ignored
  ], existing);
  const byName = (n: string) => lines.find((l) => l.extracted?.name === n || l.itemName === n)!;

  it("classifies each dish", () => {
    expect(byName("CHICKEN CHOP")).toMatchObject({ kind: "unchanged", itemId: "a" });
    expect(byName("Fish and Chips")).toMatchObject({ kind: "updated", itemId: "b", currentPrice: 800, extracted: { priceCents: 850 } });
    expect(byName("Ayam Goreng Sets")).toMatchObject({ kind: "unchanged", itemId: "c" });
    expect(byName("Ayam Goreng Sets").note).toMatch(/similar name/);
    expect(byName("Spaghetti Bolognese")).toMatchObject({ kind: "new", itemId: null });
    expect(byName("Old Dish")).toMatchObject({ kind: "new" });
    expect(byName("Chicken Wing")).toMatchObject({ kind: "updated", itemId: "g" });
    expect(duplicates).toEqual(["Chicken Chop"]);
  });

  it("lists published items offered here that are missing as removed (never drafts or unavailable ones)", () => {
    const removed = lines.filter((l) => l.kind === "removed").map((l) => l.itemId);
    expect(removed).toEqual(["d"]);
  });
});
