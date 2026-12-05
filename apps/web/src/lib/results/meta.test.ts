import type { ResultsResponse } from "@draft/api";
import { describe, expect, test } from "vitest";
import { isIndexable, resultsDescription, resultsTitle } from "./meta.ts";

const results = (overrides: Partial<ResultsResponse> = {}): ResultsResponse => ({
  code: "K7MPQ2",
  status: "voting",
  votingAudience: "link",
  genres: [],
  decades: [],
  budget: 30,
  anonymous: false,
  players: [
    {
      playerId: "a",
      displayName: "Ana",
      color: null,
      spent: 20,
      remaining: 10,
      lineup: [
        { artistId: "radiohead", name: "Radiohead", tier: 1, price: 12 },
        { artistId: "bjork", name: "Björk", tier: 2, price: 8 },
      ],
    },
    {
      playerId: "b",
      displayName: "Ben",
      color: null,
      spent: 9,
      remaining: 21,
      lineup: [{ artistId: "blur", name: "Blur", tier: 1, price: 9 }],
    },
  ],
  ...overrides,
});

test("the title names the room", () => {
  expect(resultsTitle("K7MPQ2")).toBe("Lineups · Room K7MPQ2 · Draft Party");
});

describe("resultsDescription", () => {
  test("lists each player's headliner", () => {
    expect(resultsDescription(results())).toBe("Ana: Radiohead · Ben: Blur");
  });

  test("skips empty lineups, and has a fallback when they all are", () => {
    const empty = results().players.map((player) => ({ ...player, lineup: [] }));
    expect(resultsDescription(results({ players: [results().players[0]!, empty[1]!] }))).toBe(
      "Ana: Radiohead",
    );
    expect(resultsDescription(results({ players: empty }))).toBe(
      "The lineups from a Draft Party draft.",
    );
  });
});

describe("isIndexable", () => {
  test.each([
    { audience: "public", indexable: true },
    { audience: "link", indexable: false },
    { audience: "players", indexable: false },
  ] as const)("$audience rooms: $indexable", ({ audience, indexable }) => {
    expect(isIndexable(results({ votingAudience: audience }))).toBe(indexable);
  });

  test("unknown results aren't indexable", () => {
    expect(isIndexable(null)).toBe(false);
  });
});
