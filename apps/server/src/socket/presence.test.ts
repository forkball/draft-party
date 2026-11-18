import { expect, test } from "vitest";
import { Presence } from "./presence.ts";

test("a player's first socket and last socket change who's connected, and no others do", () => {
  const presence = new Presence();
  expect(presence.add("ROOM01", "ana")).toBe(true);
  expect(presence.add("ROOM01", "ben")).toBe(true);
  expect(presence.add("ROOM01", "ana")).toBe(false);
  expect(presence.connected("ROOM01")).toEqual(["ana", "ben"]);

  expect(presence.remove("ROOM01", "ana")).toBe(false);
  expect(presence.connected("ROOM01")).toEqual(["ana", "ben"]);
  expect(presence.remove("ROOM01", "ana")).toBe(true);
  expect(presence.connected("ROOM01")).toEqual(["ben"]);
});

test("rooms are counted separately", () => {
  const presence = new Presence();
  presence.add("ROOM01", "ana");
  expect(presence.add("ROOM02", "ana")).toBe(true);
  expect(presence.remove("ROOM01", "ana")).toBe(true);
  expect(presence.connected("ROOM02")).toEqual(["ana"]);
});

test("removing someone who isn't connected changes nothing", () => {
  const presence = new Presence();
  expect(presence.remove("ROOM01", "ana")).toBe(false);
  presence.add("ROOM01", "ben");
  expect(presence.remove("ROOM01", "ana")).toBe(false);
  expect(presence.connected("ROOM01")).toEqual(["ben"]);
  expect(presence.connected("NOROOM")).toEqual([]);
});
