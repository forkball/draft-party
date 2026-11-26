import { DEFAULT_ROOM_SETTINGS } from "@draft/api";
import { expect, test } from "vitest";
import { changedSettings, firstGenres, genresLabel } from "./settings.ts";

test("returns only the settings that changed", () => {
  const after = { ...DEFAULT_ROOM_SETTINGS, budget: 50, visibility: "public" as const };
  expect(changedSettings(DEFAULT_ROOM_SETTINGS, after)).toEqual({
    budget: 50,
    visibility: "public",
  });
});

test("is empty when nothing changed", () => {
  expect(changedSettings(DEFAULT_ROOM_SETTINGS, { ...DEFAULT_ROOM_SETTINGS })).toEqual({});
});

test("compares genres by value", () => {
  const before = { ...DEFAULT_ROOM_SETTINGS, genres: ["rock" as const, "jazz" as const] };
  expect(changedSettings(before, { ...before, genres: ["rock", "jazz"] })).toEqual({});
  expect(changedSettings(before, { ...before, genres: ["rock"] })).toEqual({ genres: ["rock"] });
  expect(changedSettings(before, { ...before, genres: [] })).toEqual({ genres: [] });
});

test("labels the genres, or any genre when there are none", () => {
  expect(genresLabel([])).toBe("Any genre");
  expect(genresLabel(["hip-hop", "rnb"])).toBe("Hip-hop, R&B");
});

test("keeps the first two genres, and counts the rest", () => {
  expect(firstGenres([])).toEqual({ shown: [], more: 0 });
  expect(firstGenres(["rock", "folk"])).toEqual({ shown: ["rock", "folk"], more: 0 });
  expect(firstGenres(["pop", "rock", "indie", "jazz"])).toEqual({
    shown: ["pop", "rock"],
    more: 2,
  });
  expect(firstGenres(["pop", "rock", "indie"], 1)).toEqual({ shown: ["pop"], more: 2 });
});
