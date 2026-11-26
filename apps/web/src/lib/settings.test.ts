import { DEFAULT_ROOM_SETTINGS } from "@draft/api";
import { expect, test } from "vitest";
import { changedSettings, genresLabel, shortGenres } from "./settings.ts";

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

test("shortens a genre list to the first and a count", () => {
  expect(shortGenres([])).toEqual({ label: "Any genre", more: 0 });
  expect(shortGenres(["rock"])).toEqual({ label: "Rock", more: 0 });
  expect(shortGenres(["pop", "rock", "indie", "jazz"])).toEqual({ label: "Pop", more: 3 });
  expect(shortGenres(["pop", "rock", "indie"], 2)).toEqual({ label: "Pop, Rock", more: 1 });
});
