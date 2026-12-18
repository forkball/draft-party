import { expect, test } from "vitest";
import { voteShareText } from "./share.ts";

test("asks the players, or anyone, to vote", () => {
  expect(voteShareText("players")).toBe("Our Draft Party lineups are in. Vote on who drafted best");
  expect(voteShareText("link")).toBe("Which Draft Party lineup is best? Vote here");
});
