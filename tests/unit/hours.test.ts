import { describe, expect, it } from "vitest";
import { dailySummary, formatHoursToday, hoursForDay, isOpenNow, isOvernight, to12h, upcomingExceptions, type HourException, outletStatus, holidaysWithoutHours } from "@/lib/hours";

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

describe("outletStatus (live status, Singapore time)", () => {
  const daily = (open: string, close: string) => Array.from({ length: 7 }, (_, day) => ({ day, open, close, closed: false }));
  const tampines = { openingHours: daily("10:00", "00:30"), exceptions: [] as HourException[], temporarilyClosed: false };
  const ubi = { openingHours: daily("11:00", "22:00"), exceptions: [] as HourException[], temporarilyClosed: false };
  // Times are written in Singapore time (+08:00). 2026-12-16 is a Wednesday.
  const at = (s: string) => new Date(`${s}+08:00`);

  it("keeps Tampines open after midnight until 12:30am, then closed", () => {
    expect(outletStatus(tampines, [], at("2026-12-16T23:59:00"))).toBe("open");
    expect(outletStatus(tampines, [], at("2026-12-17T00:00:00"))).toBe("open");
    expect(outletStatus(tampines, [], at("2026-12-17T00:29:00"))).toBe("open");
    expect(outletStatus(tampines, [], at("2026-12-17T00:30:00"))).toBe("closed");
    expect(outletStatus(tampines, [], at("2026-12-17T09:59:00"))).toBe("closed");
    expect(outletStatus(tampines, [], at("2026-12-17T10:00:00"))).toBe("open");
  });

  it("handles a same-day slot (Ubi 11am – 10pm)", () => {
    expect(outletStatus(ubi, [], at("2026-12-16T10:59:00"))).toBe("closed");
    expect(outletStatus(ubi, [], at("2026-12-16T11:00:00"))).toBe("open");
    expect(outletStatus(ubi, [], at("2026-12-16T21:59:00"))).toBe("open");
    expect(outletStatus(ubi, [], at("2026-12-16T22:00:00"))).toBe("closed");
  });

  it("uses the Singapore date even when it is still the previous day in UTC", () => {
    // 07:30 on Thursday in Singapore is 23:30 on Wednesday in UTC.
    expect(outletStatus(ubi, [], new Date("2026-12-16T23:30:00Z"))).toBe("closed");
    expect(outletStatus(tampines, [], new Date("2026-12-16T16:15:00Z"))).toBe("open"); // 00:15 Thu in SG
  });

  it("says hours may differ on a public holiday without its own hours", () => {
    const xmas = [{ date: "2026-12-25", name: "Christmas Day" }];
    expect(outletStatus(ubi, xmas, at("2026-12-25T13:00:00"))).toBe("hours_may_differ");
    // ...including the hour after midnight that the holiday's late slot would cover,
    expect(outletStatus(tampines, xmas, at("2026-12-26T00:10:00"))).toBe("hours_may_differ");
    // ...but not once the outlet has hours for that date.
    const withHours = { ...ubi, exceptions: [{ date: "2026-12-25", closed: false, open: "12:00", close: "18:00", note: null }] };
    expect(outletStatus(withHours, xmas, at("2026-12-25T13:00:00"))).toBe("open");
    expect(outletStatus(withHours, xmas, at("2026-12-25T19:00:00"))).toBe("closed");
    const closedDay = { ...ubi, exceptions: [{ date: "2026-12-25", closed: true, open: null, close: null, note: null }] };
    expect(outletStatus(closedDay, xmas, at("2026-12-25T13:00:00"))).toBe("closed");
    // The day before a holiday is normal.
    expect(outletStatus(ubi, xmas, at("2026-12-24T13:00:00"))).toBe("open");
  });

  it("puts a temporary closure first, and reports unknown without hours", () => {
    expect(outletStatus({ ...ubi, temporarilyClosed: true }, [], at("2026-12-16T13:00:00"))).toBe("temporarily_closed");
    expect(outletStatus({ openingHours: [], exceptions: [], temporarilyClosed: false }, [], at("2026-12-16T13:00:00"))).toBe("unknown");
  });

  it("lists upcoming holidays the outlet has no hours for", () => {
    const hol = [{ date: "2026-12-25", name: "Christmas Day" }, { date: "2027-01-01", name: "New Year's Day" }, { date: "2027-02-06", name: "Chinese New Year" }];
    const ex = [{ date: "2027-01-01", closed: true, open: null, close: null, note: null }];
    expect(holidaysWithoutHours(ex, hol, at("2026-12-20T09:00:00"))).toEqual([{ date: "2026-12-25", name: "Christmas Day" }]);
  });
});
