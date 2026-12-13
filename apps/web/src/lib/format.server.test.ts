// @vitest-environment node
import { expect, test } from "vitest";
import { dateTime, shortDate } from "./format.ts";

test("won't format a date on the server, in the server's time zone", () => {
  expect(() => shortDate("2026-12-13T12:00:00Z")).toThrow("viewer's time zone");
  expect(() => dateTime("2026-12-13T12:00:00Z")).toThrow("viewer's time zone");
  expect(shortDate("2026-12-13T12:00:00Z", { timeZone: "UTC", now: 0 })).toBe("Dec 13, 2026");
});
