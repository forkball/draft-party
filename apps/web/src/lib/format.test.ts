// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { plural, dateTime, formatNumber, listOf, money, ordinal, shortDate } from "./format.ts";

describe("dates", () => {
  const now = Date.parse("2026-12-13T12:00:00Z");

  test("are short, with the year only when it isn't this one", () => {
    expect(shortDate("2026-11-02T10:00:00Z", { timeZone: "UTC", now })).toBe("Nov 2");
    expect(shortDate("2025-11-02T10:00:00Z", { timeZone: "UTC", now })).toBe("Nov 2, 2025");
  });

  test("fall on the viewer's day, and their year", () => {
    // Late on New Year's Eve in New York is already the new year in UTC.
    const iso = "2027-01-01T03:00:00Z";
    const newYork = { timeZone: "America/New_York", now };
    expect(shortDate(iso, newYork)).toBe("Dec 31");
    expect(shortDate(iso, { timeZone: "UTC", now })).toBe("Jan 1, 2027");
    expect(dateTime(iso, { timeZone: "America/New_York" })).toBe("Dec 31, 2026, 10:00 PM");
  });

  test("use the browser's time zone by default", () => {
    expect(shortDate(new Date(now).toISOString(), { now })).toMatch(/^Dec 1[234]$/);
  });
});

test("numbers, lists, ordinals, counts and money read in English", () => {
  expect(formatNumber(1_500_000)).toBe("1,500,000");
  expect(listOf(["Ana"])).toBe("Ana");
  expect(listOf(["Ana", "Ben"])).toBe("Ana and Ben");
  expect(listOf(["Ana", "Ben", "Cal"])).toBe("Ana, Ben, and Cal");
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
    "1st",
    "2nd",
    "3rd",
    "4th",
    "11th",
    "12th",
    "13th",
    "21st",
    "22nd",
  ]);
  expect(plural(1, "hour")).toBe("1 hour");
  expect(plural(0, "hour")).toBe("0 hours");
  expect(plural(2, "match", "matches")).toBe("2 matches");
  expect(money(12)).toBe("$12");
});
