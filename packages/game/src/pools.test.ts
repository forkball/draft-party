import { describe, expect, test } from "vitest";
import {
  isDeepEnough,
  MAX_PLAYERS,
  maxPlayersFor,
  MIN_TIER_SIZE,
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
