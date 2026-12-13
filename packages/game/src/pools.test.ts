import { describe, expect, test } from "vitest";
import {
  inPool,
  isDeepEnough,
  MAX_PLAYERS,
  maxPlayersFor,
  MIN_TIER_SIZE,
  poolFor,
  splitTiers,
  TIER_COUNT,
  tierById,
  type PoolArtist,
} from "./index.ts";

/** A pool of `size` artists, `artist-1` the most popular. */
const pool = (size: number): PoolArtist[] =>
  Array.from({ length: size }, (_, i) => ({
    id: `artist-${i + 1}`,
    name: `Artist ${i + 1}`,
    popularity: size - i,
  }));

describe("isDeepEnough", () => {
  test(`needs ${MIN_TIER_SIZE} artists in every tier for a full room`, () => {
    expect(isDeepEnough(pool(MIN_TIER_SIZE * TIER_COUNT))).toBe(true);
    expect(isDeepEnough(pool(MIN_TIER_SIZE * TIER_COUNT - 1))).toBe(false);
  });

  test("a smaller room needs fewer artists", () => {
    expect(isDeepEnough(pool(20), 2)).toBe(true);
    expect(isDeepEnough(pool(19), 2)).toBe(false);
  });
});

describe("maxPlayersFor", () => {
  test("is how many players the smallest tier has 2 artists each for, up to the cap", () => {
    expect(maxPlayersFor(pool(30))).toBe(3);
    expect(maxPlayersFor(pool(39))).toBe(3);
    expect(maxPlayersFor(pool(40))).toBe(4);
    expect(maxPlayersFor(pool(MIN_TIER_SIZE * TIER_COUNT * 2))).toBe(MAX_PLAYERS);
    expect(maxPlayersFor([])).toBe(0);
  });

  test("depends only on the pool's size", () => {
    for (const size of [0, 9, 10, 19, 20, 29, 79, 80, 81, 200]) {
      const smallest = Math.min(...splitTiers(pool(size)).map((tier) => tier.length));
      expect(maxPlayersFor(pool(size))).toBe(Math.min(MAX_PLAYERS, Math.floor(smallest / 2)));
    }
  });
});

describe("tierById", () => {
  test("gives each artist the tier splitTiers puts them in, 1 for the headliners", () => {
    const artists = pool(12);
    const tiers = tierById(artists);
    expect(tiers.size).toBe(12);
    splitTiers(artists).forEach((ids, i) => {
      for (const id of ids) expect(tiers.get(id)).toBe(i + 1);
    });
    expect(tiers.get("artist-1")).toBe(1);
    expect(tiers.get("artist-12")).toBe(TIER_COUNT);
  });

  test("is empty for an empty pool", () => {
    expect(tierById([]).size).toBe(0);
  });
});

const rock80s = { genres: ["rock"], decades: [1980] };
const untagged: { genres: string[]; decades: number[] } = { genres: [], decades: [] };

describe("inPool", () => {
  test("an empty filter allows anything", () => {
    expect(inPool(rock80s, { genres: [], decades: [] })).toBe(true);
    expect(inPool(untagged, { genres: [], decades: [] })).toBe(true);
  });

  test("needs one of the picked values in every facet the room picked from", () => {
    expect(inPool(rock80s, { genres: ["jazz", "rock"], decades: [] })).toBe(true);
    expect(inPool(rock80s, { genres: ["rock"], decades: [1990] })).toBe(false);
    expect(inPool({ ...untagged, decades: [1980] }, { genres: ["rock"], decades: [] })).toBe(false);
  });

  test("ignores what the filter holds beyond the facets", () => {
    const settings = { genres: ["rock"], decades: [], budget: 30 };
    expect(inPool(rock80s, settings)).toBe(true);
  });
});

describe("poolFor", () => {
  test("keeps the items in the pool, by the facets it reads from each", () => {
    const items = [
      { id: "a", tags: ["rock"] },
      { id: "b", tags: ["jazz"] },
    ];
    const pool = poolFor(items, { tags: ["jazz"] }, (item) => ({ tags: item.tags }));
    expect(pool).toEqual([items[1]]);
    expect(pool[0]).toBe(items[1]);
  });
});
