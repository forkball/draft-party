import { expect, test } from "vitest";
import { voteShareText } from "./share.ts";

test("asks the players, or anyone, to vote", () => {
  expect(voteShareText("K7MPQ2", "players")).toMatch(/Vote on who drafted best: room K7MPQ2/);
  expect(voteShareText("K7MPQ2", "link")).toBe(
    "Which Draft Party lineup is best? Vote on room K7MPQ2",
  );
});
