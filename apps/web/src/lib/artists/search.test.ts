import { expect, test } from "vitest";
import { groupByTier, nameMatches } from "./search.ts";

test("matches part of a name, ignoring case, accents and outer spaces", () => {
  expect(nameMatches("Björk", " BJORK ")).toBe(true);
  expect(nameMatches("Sigur Rós", "ros")).toBe(true);
  expect(nameMatches("Radiohead", "thief")).toBe(false);
});

test("a blank query matches everyone", () => {
  expect(nameMatches("Radiohead", "  ")).toBe(true);
});

test("groups artists by tier, headliners first, without empty tiers", () => {
  const artists = [
    { name: "C", tier: 3 },
    { name: "A", tier: 1 },
    { name: "B", tier: 3 },
  ];
  expect(groupByTier(artists)).toEqual([
    { tier: 1, artists: [{ name: "A", tier: 1 }] },
    {
      tier: 3,
      artists: [
        { name: "C", tier: 3 },
        { name: "B", tier: 3 },
      ],
    },
  ]);
});
