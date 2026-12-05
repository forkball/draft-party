import { describe, expect, test } from "vitest";
import {
  CreateRoomRequestSchema,
  DEFAULT_ROOM_SETTINGS,
  DisplayNameSchema,
  MAX_PLAYERS,
  RoomCodeSchema,
  RoomSettingsPatchSchema,
  RoomSettingsSchema,
} from "./rooms.ts";

describe("RoomCodeSchema", () => {
  test.each(["K7MPQ2", "k7mpq2", " K7MPQ2 "])("accepts %j as K7MPQ2", (code) => {
    expect(RoomCodeSchema.parse(code)).toBe("K7MPQ2");
  });

  test.each(["", "K7MPQ", "K7MPQ22", "K7MPQ0", "OOOOOO", "IIIIII", "LLLLLL", "111111", "K7-MPQ"])(
    "rejects %j",
    (code) => {
      expect(RoomCodeSchema.safeParse(code).success).toBe(false);
    },
  );
});

describe("DisplayNameSchema", () => {
  test.each([
    { input: "Ana", output: "Ana" },
    { input: "  Ana  ", output: "Ana" },
    { input: "x".repeat(12), output: "x".repeat(12) },
    { input: "DJ 🎧 Ünïcödé", output: "DJ 🎧 Ünïcödé" },
  ])("accepts $input", ({ input, output }) => {
    expect(DisplayNameSchema.parse(input)).toBe(output);
  });

  test.each(["", "   ", "x".repeat(13), "Ana\nBen", "Ana\u0000", "tab\there", "\u007f"])(
    "rejects %j",
    (name) => {
      expect(DisplayNameSchema.safeParse(name).success).toBe(false);
    },
  );
});

describe("room settings", () => {
  test("the defaults are valid", () => {
    expect(RoomSettingsSchema.parse(DEFAULT_ROOM_SETTINGS)).toEqual({
      maxPlayers: 4,
      budget: 30,
      openTimeoutSec: 15,
      bidTimeoutSec: 10,
      skipsPerPlayer: 3,
      votingAudience: "players",
      votingWindowHours: 24,
      visibility: "private",
      genres: [],
      decades: [],
    });
  });

  test("genres are kept in the list's order, without repeats", () => {
    const settings = RoomSettingsSchema.parse({
      ...DEFAULT_ROOM_SETTINGS,
      genres: ["jazz", "pop", "jazz"],
    });
    expect(settings.genres).toEqual(["pop", "jazz"]);
  });

  test("a genre that isn't on the list is rejected", () => {
    expect(
      RoomSettingsSchema.safeParse({ ...DEFAULT_ROOM_SETTINGS, genres: ["polka"] }).success,
    ).toBe(false);
  });

  test("decades are kept in order, without repeats", () => {
    const settings = RoomSettingsSchema.parse({
      ...DEFAULT_ROOM_SETTINGS,
      decades: [1990, 1960, 1990],
    });
    expect(settings.decades).toEqual([1960, 1990]);
  });

  test.each([1950, 1985, 2030, "1980"])("decade %j is rejected", (decade) => {
    expect(
      RoomSettingsSchema.safeParse({ ...DEFAULT_ROOM_SETTINGS, decades: [decade] }).success,
    ).toBe(false);
  });

  test.each([
    { maxPlayers: 2 },
    { maxPlayers: 4 },
    { budget: 5 },
    { budget: 500 },
    { openTimeoutSec: 5 },
    { openTimeoutSec: 60 },
    { bidTimeoutSec: 5 },
    { bidTimeoutSec: 60 },
    { skipsPerPlayer: 0 },
    { skipsPerPlayer: 10 },
    { votingWindowHours: 1 },
    { votingWindowHours: 168 },
    { votingAudience: "link" },
    { votingAudience: "public" },
    { visibility: "public" },
    {},
  ])("a patch accepts %o", (patch) => {
    expect(RoomSettingsPatchSchema.parse(patch)).toEqual(patch);
  });

  test.each([
    { patch: { maxPlayers: 1 }, field: "maxPlayers" },
    { patch: { maxPlayers: MAX_PLAYERS + 1 }, field: "maxPlayers" },
    { patch: { budget: 4 }, field: "budget" },
    { patch: { budget: 501 }, field: "budget" },
    { patch: { budget: 30.5 }, field: "budget" },
    { patch: { budget: "30" }, field: "budget" },
    { patch: { openTimeoutSec: 4 }, field: "openTimeoutSec" },
    { patch: { openTimeoutSec: 61 }, field: "openTimeoutSec" },
    { patch: { bidTimeoutSec: 4 }, field: "bidTimeoutSec" },
    { patch: { bidTimeoutSec: 61 }, field: "bidTimeoutSec" },
    { patch: { skipsPerPlayer: -1 }, field: "skipsPerPlayer" },
    { patch: { skipsPerPlayer: 11 }, field: "skipsPerPlayer" },
    { patch: { votingWindowHours: 0 }, field: "votingWindowHours" },
    { patch: { votingWindowHours: 169 }, field: "votingWindowHours" },
    { patch: { votingAudience: "everyone" }, field: "votingAudience" },
    { patch: { visibility: "secret" }, field: "visibility" },
    { patch: { budget: null }, field: "budget" },
  ])("a patch rejects $patch, naming $field", ({ patch, field }) => {
    const result = RoomSettingsPatchSchema.safeParse(patch);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
  });

  test("a patch rejects unknown settings", () => {
    expect(RoomSettingsPatchSchema.safeParse({ theme: "sports" }).success).toBe(false);
  });
});

test("CreateRoomRequestSchema trims the name and allows leaving out settings", () => {
  expect(CreateRoomRequestSchema.parse({ displayName: " Ana " })).toEqual({ displayName: "Ana" });
});
