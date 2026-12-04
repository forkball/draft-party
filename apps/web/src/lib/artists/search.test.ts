import { expect, test } from "vitest";
import { nameMatches } from "./search.ts";

test("matches part of a name, ignoring case, accents and outer spaces", () => {
  expect(nameMatches("Björk", " BJORK ")).toBe(true);
  expect(nameMatches("Sigur Rós", "ros")).toBe(true);
  expect(nameMatches("Radiohead", "thief")).toBe(false);
});

test("a blank query matches everyone", () => {
  expect(nameMatches("Radiohead", "  ")).toBe(true);
});
