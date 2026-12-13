import { MAX_PLAYERS, maxPlayersFor, MIN_TIER_SIZE, poolFor, TIER_COUNT } from "@draft/game";
import { describe, expect, test } from "vitest";
import { filterArtist, isGenre, type FilterableArtist } from "./catalog.ts";
import type { Decade, Genre } from "./rooms.ts";

describe("isGenre", () => {
  test("is whether a genre is on the list", () => {
    expect(isGenre("rock")).toBe(true);
    expect(isGenre("k-pop")).toBe(false);
  });
});

describe("pools", () => {
  // Enough 2010s rock for a full room; 30 1980s artists, 25 of them rock, who also have a 2010s
  // track; and 30 1960s jazz artists.
  const full = MIN_TIER_SIZE * TIER_COUNT;
  const artists: (FilterableArtist & { id: string })[] = Array.from(
    { length: full + 60 },
    (_, i) => ({
      id: `artist-${i + 1}`,
      ...(i < full
        ? { genres: ["rock"], years: [2015, 2019] }
        : i < full + 30
          ? { genres: i < full + 25 ? ["rock"] : ["pop"], years: [1984, 2012] }
          : { genres: ["jazz"], years: [1961] }),
    }),
  );
  const pool = (genres: Genre[], decades: Decade[]) =>
    poolFor(artists, { genres, decades }, filterArtist);

  test("an artist is filtered by their genres and the decades of their top tracks", () => {
    expect(filterArtist({ ...artists[full]!, genres: ["rock", "pop"] })).toEqual({
      genres: ["rock", "pop"],
      decades: [1980, 2010],
    });
    // Before the first decade a room can pick, or without years: in no decade.
    expect(filterArtist({ ...artists[0]!, years: [1957] }).decades).toEqual([]);
    expect(filterArtist({ ...artists[0]!, years: undefined }).decades).toEqual([]);
  });

  test("an admin's decades replace the ones their top tracks give", () => {
    expect(filterArtist({ ...artists[0]!, years: [1993, 1957], decades: [1960] }).decades).toEqual([
      1960,
    ]);
  });

  test("a pool is the artists in any of the genres, with a top track from any of the decades", () => {
    expect(pool([], [])).toHaveLength(full + 60);
    expect(pool(["rock"], [])).toHaveLength(full + 25);
    expect(pool(["jazz", "rock"], [])).toHaveLength(full + 55);
    expect(pool(["folk"], [])).toEqual([]);
    expect(pool([], [1980])).toHaveLength(30);
    expect(pool([], [1980, 1960])).toHaveLength(60);
    expect(pool([], [2010])).toHaveLength(full + 30);
    expect(pool(["rock"], [1980])).toHaveLength(25);
    expect(pool(["jazz"], [1980])).toEqual([]);
    expect(pool(["rock", "jazz"], [1980, 1960])).toHaveLength(55);
  });

  test("keeps the artists it's given", () => {
    expect(pool(["jazz"], [])[0]).toBe(artists[full + 30]);
  });

  test("how many players a pool is enough for depends only on its size", () => {
    // 25 artists: 5 a tier, enough for 2 players. 30: 6 a tier, 3 players.
    expect(maxPlayersFor(pool(["rock"], [1980]))).toBe(2);
    expect(maxPlayersFor(pool([], [1980]))).toBe(3);
    expect(maxPlayersFor(pool([], [2010]))).toBe(MAX_PLAYERS);
  });
});
