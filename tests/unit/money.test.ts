import { describe, expect, it } from "vitest";
import { formatSGD, fromCents, multiplyCents, percent, toCents, toCentsOrNull } from "@/lib/money";

describe("toCents", () => {
  it.each([
    ["12.30", 1230], ["12.3", 1230], ["12", 1200], ["0.05", 5], ["-1.05", -105], ["S$1,234.50", 123450], ["1,234,567", 123456700], ["$7.90", 790],
    [12.3, 1230], [0.1 + 0.2, 30],
  ])("%s → %d", (input, cents) => expect(toCents(input as string | number)).toBe(cents));

  it.each(["", "abc", "1.234", "1e3", "12.", "--1", "17,00.5", "1,23", "12,3456.00"])("rejects %j", (bad) => expect(() => toCents(bad)).toThrow());
  it("rejects null/undefined", () => {
    expect(() => toCents(null)).toThrow();
    expect(toCentsOrNull(null)).toBeNull();
    expect(toCentsOrNull("")).toBeNull();
  });
});

describe("fromCents", () => {
  it.each([[1230, "12.30"], [5, "0.05"], [-105, "-1.05"], [0, "0.00"]])("%d → %s", (c, s) => expect(fromCents(c)).toBe(s));
  it("round-trips", () => {
    for (const c of [0, 1, 99, 100, 101, 123456, -42]) expect(toCents(fromCents(c))).toBe(c);
  });
});

describe("multiplyCents (matches SQL round(q*p, 2))", () => {
  it("whole quantities", () => expect(multiplyCents(790, 3)).toBe(2370));
  it("fractional quantity rounds half-up", () => {
    expect(multiplyCents(333, "0.5")).toBe(167); // 1.665 → 1.67
    expect(multiplyCents(101, "1.5")).toBe(152); // 1.515 → 1.52
  });
  it("no floating-point drift", () => expect(multiplyCents(10, "3")).toBe(30));
});

describe("percent / formatSGD", () => {
  it("percent with one decimal and null for zero denominator", () => {
    expect(percent(250, 1000)).toBe(25);
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(5, 0)).toBeNull();
  });
  it("formats SGD and shows a dash for missing", () => {
    expect(formatSGD(123450)).toMatch(/1,234\.50/);
    expect(formatSGD(null)).toBe("—");
  });
});
