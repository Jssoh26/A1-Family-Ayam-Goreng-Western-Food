import { describe, expect, it } from "vitest";
import { parseSgDate, resolvePeriod, sgDateString } from "@/lib/periods";

// 2026-12-10 01:30 in Singapore = 2026-12-09 17:30 UTC (a Thursday in SG).
const now = new Date("2026-12-09T17:30:00Z");
const iso = (d: Date | null) => d?.toISOString();

describe("resolvePeriod (Singapore time, [start, end))", () => {
  it("today uses the SG calendar day, not UTC", () => {
    const p = resolvePeriod("today", now);
    expect(iso(p.start)).toBe("2026-12-09T16:00:00.000Z");
    expect(iso(p.end)).toBe("2026-12-10T16:00:00.000Z");
    expect(iso(p.previous!.start)).toBe("2026-12-08T16:00:00.000Z");
  });
  it("this week starts on Monday", () => {
    const p = resolvePeriod("this_week", now);
    expect(sgDateString(p.start!)).toBe("2026-12-07");
    expect(sgDateString(new Date(p.end.getTime() - 1))).toBe("2026-12-13");
  });
  it("last month across a year boundary", () => {
    const p = resolvePeriod("last_month", new Date("2026-01-15T04:00:00Z"));
    expect(sgDateString(p.start!)).toBe("2025-12-01");
    expect(sgDateString(p.end)).toBe("2026-01-01");
    expect(sgDateString(p.previous!.start)).toBe("2025-11-01");
  });
  it("this year / lifetime", () => {
    expect(sgDateString(resolvePeriod("this_year", now).start!)).toBe("2026-01-01");
    const l = resolvePeriod("lifetime", now);
    expect(l.start).toBeNull();
    expect(l.previous).toBeNull();
  });
  it("custom range is inclusive of the 'to' date and compares with an equal-length previous period", () => {
    const p = resolvePeriod("custom", now, { from: "2026-11-01", to: "2026-11-30" });
    expect(sgDateString(p.start!)).toBe("2026-11-01");
    expect(sgDateString(p.end)).toBe("2026-12-01");
    expect(sgDateString(p.previous!.start)).toBe("2026-10-02");
  });
  it("custom range with to < from collapses to one day", () => {
    const p = resolvePeriod("custom", now, { from: "2026-11-10", to: "2026-11-01" });
    expect(p.end.getTime() - p.start!.getTime()).toBe(86_400_000);
  });
});

describe("parseSgDate", () => {
  it("rejects impossible dates", () => {
    expect(parseSgDate("2026-02-30")).toBeNull();
    expect(parseSgDate("2026-13-01")).toBeNull();
    expect(parseSgDate("10/12/2026")).toBeNull();
    expect(parseSgDate("2024-02-29")).not.toBeNull();
  });
});
