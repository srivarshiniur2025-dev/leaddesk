import { describe, expect, it } from "vitest";
import { kolkataDay, previousKolkataDay } from "@/lib/reports/daily-summary";

const HOUR = 60 * 60 * 1000;

describe("previousKolkataDay", () => {
  it("covers yesterday from 00:00 to 24:00 India time when the schedule runs at 18:30 IST", () => {
    // 18:30 IST on 23 December is 13:00 UTC.
    expect(previousKolkataDay(new Date("2026-12-23T13:00:00Z"))).toEqual({
      date: "2026-12-22",
      start: new Date("2026-12-21T18:30:00Z"),
      end: new Date("2026-12-22T18:30:00Z"),
    });
  });

  it("uses the India date, not the UTC date, when the two differ", () => {
    // 01:30 IST on 23 December is still 22 December in UTC.
    const day = previousKolkataDay(new Date("2026-12-22T20:00:00Z"));

    expect(day.date).toBe("2026-12-22");
    expect(day.start).toEqual(new Date("2026-12-21T18:30:00Z"));
  });

  it("switches to the next day exactly at midnight India time", () => {
    expect(previousKolkataDay(new Date("2026-12-22T18:29:59.999Z")).date).toBe("2026-12-21");
    expect(previousKolkataDay(new Date("2026-12-22T18:30:00.000Z")).date).toBe("2026-12-22");
  });

  it.each([
    ["the end of a year", "2027-01-01T04:00:00Z", "2026-12-31"],
    ["the end of February in a leap year", "2028-03-01T04:00:00Z", "2028-02-29"],
    ["the end of February in other years", "2027-03-01T04:00:00Z", "2027-02-28"],
  ])("handles %s", (_case, now, expectedDate) => {
    expect(previousKolkataDay(new Date(now)).date).toBe(expectedDate);
  });

  it("matches kolkataDay for the same date", () => {
    expect(previousKolkataDay(new Date("2026-12-23T13:00:00Z"))).toEqual(kolkataDay("2026-12-22"));
  });

  it("always covers exactly 24 hours, starting at 18:30 UTC", () => {
    for (const now of ["2026-01-15T00:00:00Z", "2026-06-15T12:00:00Z", "2026-12-31T23:59:59Z"]) {
      const { start, end } = previousKolkataDay(new Date(now));
      expect(end.getTime() - start.getTime()).toBe(24 * HOUR);
      expect(start.toISOString()).toMatch(/T18:30:00\.000Z$/);
    }
  });
});

describe("kolkataDay", () => {
  it.each([
    ["2026-03-01", "2026-02-28T18:30:00.000Z", "2026-03-01T18:30:00.000Z"],
    ["2028-02-29", "2028-02-28T18:30:00.000Z", "2028-02-29T18:30:00.000Z"],
    ["2027-01-01", "2026-12-31T18:30:00.000Z", "2027-01-01T18:30:00.000Z"],
  ])("covers %s from 00:00 to 24:00 India time", (date, start, end) => {
    expect(kolkataDay(date)).toEqual({ date, start: new Date(start), end: new Date(end) });
  });
});
