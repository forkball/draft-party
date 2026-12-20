import { describe, expect, test } from "vitest";
import {
  CreateRoomRequestSchema,
  DEFAULT_ROOM_SETTINGS,
  DisplayNameSchema,
  LineupNameSchema,
  sanitizeDisplayName,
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
    { input: "José", output: "José" },
    { input: "Zoë", output: "Zoë" },
    { input: "田中太郎", output: "田中太郎" },
    { input: "김민준", output: "김민준" },
    { input: "محمد", output: "محمد" },
    { input: "می\u200cخواهم", output: "می\u200cخواهم" },
    { input: "👨\u200d👩\u200d👧\u200d👦", output: "👨\u200d👩\u200d👧\u200d👦" },
    { input: "🏳️\u200d🌈", output: "🏳️\u200d🌈" },
    { input: "👩🏽\u200d💻", output: "👩🏽\u200d💻" },
    { input: "🇧🇷🇯🇵", output: "🇧🇷🇯🇵" },
    {
      input: "🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}",
      output: "🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}",
    },
    // Composed and decomposed é are the same name once normalized.
    { input: "Jose\u0301", output: "Jos\u00e9" },
  ])("accepts $input", ({ input, output }) => {
    expect(DisplayNameSchema.parse(input)).toBe(output);
  });

  test.each(["", "   ", "x".repeat(13), "Ana\nBen", "Ana\u0000", "tab\there", "\u007f"])(
    "rejects %j",
    (name) => {
      expect(DisplayNameSchema.safeParse(name).success).toBe(false);
    },
  );

  test.each([
    ["zero-width space", "A\u200bna"],
    ["only a zero-width space", "\u200b"],
    ["zero-width non-joiner between Latin letters", "A\u200cna"],
    ["zero-width joiner between Latin letters", "A\u200dna"],
    ["word joiner", "A\u2060na"],
    ["BOM", "A\ufeffna"],
    ["soft hyphen", "A\u00adna"],
    ["right-to-left override", "Ana\u202e"],
    ["bidi isolate", "\u2066Ana\u2069"],
    ["Arabic letter mark", "\u061cAna"],
    ["joiner at the start of an emoji", "\u200d👨"],
    ["joiner at the end of an emoji", "👨\u200d"],
    ["joiner between an emoji and a letter", "👨\u200dA"],
    ["tag characters with no flag", "Ana\u{E0067}\u{E007F}"],
    ["ASCII hidden in tag characters", "🏴\u{E0067}\u{E0062}"],
  ])("rejects %s", (_label, name) => {
    expect(DisplayNameSchema.safeParse(name).success).toBe(false);
  });

  test("counts the length after normalizing", () => {
    expect(DisplayNameSchema.parse("e\u0301".repeat(12))).toBe("\u00e9".repeat(12));
  });
});

describe("sanitizeDisplayName", () => {
  test.each([
    { input: "A\u200bn\u202ea", output: "Ana" },
    { input: "\u200b\u200b", output: "" },
    { input: "  Ana\u0000 ", output: "Ana" },
    { input: "👨\u200d👩\u200d👧\u200d👦", output: "👨\u200d👩\u200d👧\u200d👦" },
    { input: "🏳️\u200d🌈\u200b", output: "🏳️\u200d🌈" },
    { input: "A\u200dna", output: "Ana" },
    { input: "می\u200cخواهم", output: "می\u200cخواهم" },
    { input: "Jose\u0301", output: "Jos\u00e9" },
  ])("turns $input into $output", ({ input, output }) => {
    expect(sanitizeDisplayName(input)).toBe(output);
  });

  test("leaves what the schema accepts as the schema returns it", () => {
    for (const name of ["Ana", "田中", "محمد", "👨\u200d👩\u200d👧", "🇧🇷"]) {
      expect(sanitizeDisplayName(name)).toBe(DisplayNameSchema.parse(name));
    }
  });
});

describe("room settings", () => {
  test("the defaults are valid", () => {
    expect(RoomSettingsSchema.parse(DEFAULT_ROOM_SETTINGS)).toEqual({
      maxPlayers: 4,
      budget: 30,
      openTimeoutSec: 13,
      bidTimeoutSec: 10,
      skipsPerPlayer: 3,
      tierOrder: "bottomUp",
      votingAudience: "players",
      votingWindowHours: 24,
      visibility: "private",
      display: false,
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
    { tierOrder: "topDown" },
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
    { patch: { tierOrder: "sideways" }, field: "tierOrder" },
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

describe("LineupNameSchema", () => {
  test("takes the display name's rules, with room for a festival's name", () => {
    expect(LineupNameSchema.parse("  The Great Escape 🎪 ")).toBe("The Great Escape 🎪");
    expect(LineupNameSchema.parse("x".repeat(40))).toBe("x".repeat(40));
    for (const name of ["", "   ", "x".repeat(41), "Fest\u200b", "Fest\u0007"]) {
      expect(LineupNameSchema.safeParse(name).success).toBe(false);
    }
  });
});
