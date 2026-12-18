import { describe, expect, test } from "vitest";
import { isIndexable, resultsTitle } from "./meta.ts";
import { resultsResponse } from "../fixtures/api.ts";

const results = resultsResponse;

test("the tab's title names the room", () => {
  expect(resultsTitle("K7MPQ2")).toBe("Lineups · Room K7MPQ2 · Draft Party");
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
