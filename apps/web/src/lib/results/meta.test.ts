import { describe, expect, test } from "vitest";
import { isIndexable, resultsDescription, resultsTitle } from "./meta.ts";
import { resultsResponse } from "../fixtures/api.ts";

const results = resultsResponse;

test("the tab's title names the room", () => {
  expect(resultsTitle("K7MPQ2")).toBe("Lineups · Room K7MPQ2 · Draft Party");
});

describe("resultsDescription", () => {
  test("lists each lineup's headliner, and no players", () => {
    expect(resultsDescription(results())).toBe("Headliners: Radiohead and Blur.");
  });

  test("skips empty lineups, and has a fallback when they all are", () => {
    const empty = results().players.map((player) => ({ ...player, lineup: [] }));
    expect(resultsDescription(results({ players: [results().players[0]!, empty[1]!] }))).toBe(
      "Headliners: Radiohead.",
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
