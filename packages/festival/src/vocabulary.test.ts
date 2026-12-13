import { expect, test } from "vitest";
import { decadeLabel, decadeOf, decadesOf, isInDecade } from "./decades.ts";
import { genreLabel } from "./genres.ts";
import { tierLabel } from "./tiers.ts";

test("puts a year in its decade", () => {
  expect(decadeOf(1980)).toBe(1980);
  expect(decadeOf(1989)).toBe(1980);
  expect(decadeOf(2001)).toBe(2000);
});

test("lists the decades of some years once each, earliest first", () => {
  expect(decadesOf([1994, 1971, 1999, 1958])).toEqual([1950, 1970, 1990]);
  expect(decadesOf([])).toEqual([]);
});

test("finds a decade among an artist's years", () => {
  expect(isInDecade([1965, 1983], 1980)).toBe(true);
  expect(isInDecade([1965, 1983], 1970)).toBe(false);
  expect(isInDecade(undefined, 1980)).toBe(false);
});

test("names decades, genres and tiers", () => {
  expect(decadeLabel(1980)).toBe("1980s");
  expect(genreLabel("rnb")).toBe("R&B");
  expect(genreLabel("metal")).toBe("metal");
  expect(genreLabel("toString")).toBe("toString");
  expect(tierLabel(1)).toBe("Headliner");
  expect(tierLabel(5)).toBe("Opener");
  expect(tierLabel(6)).toBe("Tier 6");
});
