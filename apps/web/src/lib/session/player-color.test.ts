import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadPlayerColor, PLAYER_COLOR_KEY, savePlayerColor } from "./player-color.ts";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("remembers the color picked", () => {
  expect(loadPlayerColor()).toBeUndefined();
  savePlayerColor("green");
  expect(loadPlayerColor()).toBe("green");
});

test("ignores a stored value that isn't a color in the palette", () => {
  localStorage.setItem(PLAYER_COLOR_KEY, "beige");
  expect(loadPlayerColor()).toBeUndefined();
});

test("storage that throws means no color, and saving does nothing", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadPlayerColor()).toBeUndefined();
  expect(() => savePlayerColor("red")).not.toThrow();
});
