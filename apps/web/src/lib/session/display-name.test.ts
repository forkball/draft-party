import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DISPLAY_NAME_KEY, loadDisplayName, saveDisplayName } from "./display-name.ts";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("remembers the name used, trimmed", () => {
  saveDisplayName("  Ana ");
  expect(loadDisplayName()).toBe("Ana");
});

test("cleans a remembered name that has invisible characters, so the form doesn't reject it", () => {
  localStorage.setItem(DISPLAY_NAME_KEY, "A​na‮");
  expect(loadDisplayName()).toBe("Ana");
});

test("keeps a joiner inside an emoji", () => {
  saveDisplayName("👨‍👩‍👧");
  expect(loadDisplayName()).toBe("👨‍👩‍👧");
});

test("storage that throws means no name, and saving does nothing", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadDisplayName()).toBe("");
  expect(() => saveDisplayName("Ana")).not.toThrow();
});
