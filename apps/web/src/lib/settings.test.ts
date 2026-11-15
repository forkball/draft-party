import { DEFAULT_ROOM_SETTINGS } from "@draft/api";
import { expect, test } from "vitest";
import { changedSettings } from "./settings.ts";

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
