import { describe, expect, it } from "vitest";
import { dailySummary, formatHoursToday, hoursForDay, isOpenNow, isOvernight, to12h, upcomingExceptions, type HourException } from "@/lib/hours";

const daily = (open: string, close: string) => Array.from({ length: 7 }, (_, day) => ({ day, open, close, closed: false }));
const tampines = daily("10:00", "00:30");
const ubi = daily("11:00", "22:00");
// 2026-12-11 is a Friday. Singapore is UTC+8.
const sg = (iso: string) => new Date(`${iso}+08:00`);

describe("hours formatting", () => {
  it("formats times, including midnight and past-midnight closing", () => {
    expect(to12h("00:30")).toBe("12:30am");
    expect(to12h("00:00")).toBe("midnight");
    expect(to12h("22:00")).toBe("10pm");
    expect(hoursForDay(tampines, 0)).toBe("10am – 12:30am");
    expect(dailySummary(ubi)).toBe("Daily 11am – 10pm");
    expect(dailySummary([...ubi.slice(0, 6), { day: 6, open: "11:00", close: "20:00", closed: false }])).toBeNull();
    expect(isOvernight("10:00", "00:30")).toBe(true);
    expect(isOvernight("11:00", "22:00")).toBe(false);
  });
});

describe("isOpenNow", () => {
  it("handles hours that run past midnight", () => {
    expect(isOpenNow(tampines, sg("2026-12-11T09:59:00"))).toBe(false);
    expect(isOpenNow(tampines, sg("2026-12-11T10:00:00"))).toBe(true);
    expect(isOpenNow(tampines, sg("2026-12-11T23:59:00"))).toBe(true);
    expect(isOpenNow(tampines, sg("2026-12-12T00:20:00"))).toBe(true); // Friday's hours spill into Saturday
    expect(isOpenNow(tampines, sg("2026-12-12T00:30:00"))).toBe(false);
  });
  it("handles same-day hours", () => {
    expect(isOpenNow(ubi, sg("2026-12-11T21:59:00"))).toBe(true);
    expect(isOpenNow(ubi, sg("2026-12-11T22:00:00"))).toBe(false);
    expect(isOpenNow(ubi, sg("2026-12-11T10:59:00"))).toBe(false);
  });
  it("applies date exceptions and temporary closures", () => {
    const xmas: HourException[] = [{ date: "2026-12-25", closed: true, open: null, close: null, note: "Christmas Day" }];
    expect(isOpenNow(tampines, sg("2026-12-25T12:00:00"), xmas)).toBe(false);
    expect(isOpenNow(tampines, sg("2026-12-25T00:20:00"), xmas)).toBe(true); // Christmas Eve's late hours still apply
    expect(isOpenNow(tampines, sg("2026-12-26T00:20:00"), xmas)).toBe(false); // nothing spills over from a closed day
    const short: HourException[] = [{ date: "2026-12-31", closed: false, open: "10:00", close: "18:00", note: "New Year's Eve" }];
    expect(isOpenNow(tampines, sg("2026-12-31T19:00:00"), short)).toBe(false);
    expect(isOpenNow(tampines, sg("2026-12-11T12:00:00"), [], true)).toBe(false);
    expect(isOpenNow([], sg("2026-12-11T12:00:00"))).toBeNull();
  });
  it("describes today, including exceptions", () => {
    const ex: HourException[] = [{ date: "2026-12-25", closed: true, open: null, close: null, note: "Christmas Day" }];
    expect(formatHoursToday(ubi, null, sg("2026-12-25T12:00:00"), ex)).toBe("Today: Closed (Christmas Day)");
    expect(formatHoursToday(ubi, null, sg("2026-12-24T12:00:00"), ex)).toBe("Today: 11am – 10pm");
    expect(formatHoursToday(ubi, null, sg("2026-12-24T12:00:00"), ex, true)).toBe("Temporarily closed");
    expect(upcomingExceptions([...ex, { date: "2026-01-01", closed: true, open: null, close: null, note: null }], sg("2026-12-11T12:00:00")).map((e) => e.date)).toEqual(["2026-12-25"]);
  });
});
