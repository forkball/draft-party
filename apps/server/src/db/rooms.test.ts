import { DEFAULT_ROOM_SETTINGS, GENRES } from "@draft/api";
import { describe, expect, test, vi } from "vitest";
import { playerOf, readSettings } from "./rooms.ts";

describe("readSettings", () => {
  test("reads valid settings as stored", () => {
    const stored = {
      ...DEFAULT_ROOM_SETTINGS,
      maxPlayers: 4,
      genres: [GENRES[0]],
      decades: [1990],
    };
    expect(readSettings(stored)).toEqual(stored);
  });

  test("fills in settings that predate the stored room, without a warning", () => {
    const warn = vi.fn();
    expect(readSettings({ maxPlayers: 3 }, warn)).toEqual({
      ...DEFAULT_ROOM_SETTINGS,
      maxPlayers: 3,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test.each([null, undefined, "x", 7, [], [1]])("falls back to defaults for %j", (stored) => {
    expect(readSettings(stored)).toEqual(DEFAULT_ROOM_SETTINGS);
  });

  test("falls back per setting, keeping the valid ones", () => {
    const warn = vi.fn();
    const read = readSettings(
      {
        maxPlayers: 999,
        budget: "lots",
        votingAudience: "everyone",
        visibility: "public",
        bidTimeoutSec: 1.5,
      },
      warn,
    );
    expect(read).toEqual({ ...DEFAULT_ROOM_SETTINGS, visibility: "public" });
    expect(warn).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledWith(
      { setting: "maxPlayers", stored: 999 },
      expect.stringContaining("default"),
    );
  });

  test("keeps only the genres and decades that are still valid, in order", () => {
    const warn = vi.fn();
    const read = readSettings(
      {
        genres: [GENRES[2], "polka-metal", GENRES[0], GENRES[2]],
        decades: [2010, 1850, "1990", 1990],
      },
      warn,
    );
    expect(read.genres).toEqual([GENRES[0], GENRES[2]]);
    expect(read.decades).toEqual([1990, 2010]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  test("falls back to the default for a list that isn't a list", () => {
    expect(readSettings({ genres: "rock", decades: { 0: 1990 } })).toEqual(DEFAULT_ROOM_SETTINGS);
  });

  test("drops unknown keys, such as a setting that was removed", () => {
    const read = readSettings({ ...DEFAULT_ROOM_SETTINGS, rounds: 5 });
    expect(read).toEqual(DEFAULT_ROOM_SETTINGS);
    expect(read).not.toHaveProperty("rounds");
  });
});

describe("playerOf", () => {
  test("reads a player from any row that has their columns", () => {
    const row = { player_id: "p-1", display_name: "Ana", color: "red", ready: true };
    expect(playerOf(row)).toEqual({ playerId: "p-1", displayName: "Ana", color: "red" });
  });
});
