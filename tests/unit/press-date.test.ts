import { describe, expect, it } from "vitest";
import { formatPressDate, mediaSrc, pressDateFromParts } from "@/lib/press-date";

describe("formatPressDate", () => {
  it("shows only the verified precision", () => {
    expect(formatPressDate("2012-12-08", "day")).toBe("8 December 2012");
    expect(formatPressDate("2012-12-08", "month")).toBe("December 2012");
    expect(formatPressDate("2019-01-01", "year")).toBe("2019");
  });
  it("returns null for missing or malformed dates", () => {
    expect(formatPressDate(null, "day")).toBeNull();
    expect(formatPressDate("08/12/2012", "day")).toBeNull();
  });
});

describe("pressDateFromParts", () => {
  it("derives the precision from what was entered", () => {
    expect(pressDateFromParts(2019, null, null)).toEqual({ date: "2019-01-01", precision: "year" });
    expect(pressDateFromParts(2012, 12, null)).toEqual({ date: "2012-12-01", precision: "month" });
    expect(pressDateFromParts(2012, 12, 8)).toEqual({ date: "2012-12-08", precision: "day" });
    expect(pressDateFromParts(null, null, null)).toEqual({ date: null, precision: "year" });
  });
  it("rejects impossible or partial dates", () => {
    expect(pressDateFromParts(2023, 2, 29)).toHaveProperty("error");
    expect(pressDateFromParts(2024, 2, 29)).toEqual({ date: "2024-02-29", precision: "day" });
    expect(pressDateFromParts(2012, null, 8)).toHaveProperty("error");
    expect(pressDateFromParts(null, 12, null)).toHaveProperty("error");
  });
});

describe("mediaSrc", () => {
  it("keeps site files and routes storage paths through /media", () => {
    expect(mediaSrc("/brand/press/tidbits-mag.png")).toBe("/brand/press/tidbits-mag.png");
    expect(mediaSrc("public/press/abc.png")).toBe("/media/public/press/abc.png");
  });
});
