import { describe, expect, test } from "vitest";
import { afterSignIn, authPage, returnRoom } from "./return-room.ts";

const at = (search: string) => new URL(`https://draft.example/sign-in${search}`);

describe("returnRoom", () => {
  test.each(["?room=K7MPQ2", "?room=k7mpq2"])("reads the room code in %s", (search) => {
    expect(returnRoom(at(search))).toBe("K7MPQ2");
  });

  test.each(["", "?room=", "?room=/admin", "?room=https://evil.example", "?room=K7MPQ"])(
    "ignores anything but a room code: %j",
    (search) => {
      expect(returnRoom(at(search))).toBeNull();
    },
  );
});

test("goes back to the room's vote page after signing in, or home", () => {
  expect(afterSignIn("K7MPQ2")).toBe("/vote/K7MPQ2");
  expect(afterSignIn(null)).toBe("/");
});

test("links between sign-up and sign-in keep the room", () => {
  expect(authPage("/sign-in", "K7MPQ2")).toBe("/sign-in?room=K7MPQ2");
  expect(authPage("/sign-up", "K7MPQ2")).toBe("/sign-up?room=K7MPQ2");
  expect(authPage("/sign-in", null)).toBe("/sign-in");
});
