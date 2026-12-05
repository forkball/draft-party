import { DEFAULT_ROOM_SETTINGS, type FilterArtist } from "@draft/api";
import { expect, test } from "vitest";
import {
  changedSettings,
  decadesLabel,
  firstLabels,
  genresLabel,
  playersFor,
  settingsBrief,
} from "./settings.ts";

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

test("keeps the first two labels, and counts the rest", () => {
  expect(firstLabels([])).toEqual({ shown: [], more: 0 });
  expect(firstLabels(["Rock", "Folk"])).toEqual({ shown: ["Rock", "Folk"], more: 0 });
  expect(firstLabels(["Pop", "Rock", "Indie", "Jazz"])).toEqual({
    shown: ["Pop", "Rock"],
    more: 2,
  });
  expect(firstLabels(["Pop", "Rock", "Indie"], 1)).toEqual({ shown: ["Pop"], more: 2 });
});

test("labels the decades, or any decade when there are none", () => {
  expect(decadesLabel([])).toBe("Any decade");
  expect(decadesLabel([1960, 1980])).toBe("1960s, 1980s");
});

test("counts the players a choice of genres and decades has enough artists for", () => {
  const artists: FilterArtist[] = [
    ...Array.from({ length: 30 }, (): FilterArtist => ({ genres: ["rock"], decades: [1980] })),
    ...Array.from({ length: 50 }, (): FilterArtist => ({ genres: ["pop"], decades: [1980, 2010] })),
  ];
  // 10 artists a player, up to 8.
  expect(playersFor(artists, [], [])).toBe(8);
  expect(playersFor(artists, ["rock"], [])).toBe(3);
  expect(playersFor(artists, [], [2010])).toBe(5);
  expect(playersFor(artists, ["rock"], [2010])).toBe(0);
  expect(playersFor(artists, ["rock", "pop"], [1980])).toBe(8);
  expect(playersFor([], [], [])).toBe(0);
});

test("sums up a room's settings in one line", () => {
  const settings = { ...DEFAULT_ROOM_SETTINGS, budget: 50, genres: ["rock" as const] };
  expect(settingsBrief(settings)).toEqual([
    "Rock",
    "Any decade",
    "$50 budget",
    "3 skips",
    "Players vote",
  ]);
  expect(
    settingsBrief({
      ...DEFAULT_ROOM_SETTINGS,
      decades: [1980, 1990],
      skipsPerPlayer: 1,
      votingAudience: "link",
    }),
  ).toEqual(["Any genre", "1980s, 1990s", "$30 budget", "1 skip", "Anyone with the link votes"]);
});
