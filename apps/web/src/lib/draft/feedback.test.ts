import { expect, test } from "vitest";
import { describeUpdate } from "./feedback.ts";
import { ANA, ARTISTS, BEN, CAL, holding, lotBreak, outbid, viewOf } from "./fixtures.ts";

test("someone else's bid over yours is an outbid", () => {
  const { before, events } = outbid();
  const feedback = describeUpdate(viewOf(before, ANA), events, ANA, ARTISTS);
  expect(feedback).toEqual({ announcements: ["Ben bid $6."], outbid: true });
});

test("a bid is only an outbid for the player who held the high bid", () => {
  const { before, events } = outbid();
  expect(describeUpdate(viewOf(before, CAL), events, CAL, ARTISTS).outbid).toBe(false);
  expect(describeUpdate(viewOf(before, BEN), events, BEN, ARTISTS)).toEqual({
    announcements: ["You bid $6."],
    outbid: false,
  });
});

test("announces openings and wins by name", () => {
  const opened = holding();
  expect(describeUpdate(viewOf(opened.before, BEN), opened.events, BEN, ARTISTS)).toEqual({
    announcements: ["Ana opened at $3."],
    outbid: false,
  });

  const won = lotBreak();
  const artist = ARTISTS[won.before.lot!.artistId]!.name;
  expect(describeUpdate(viewOf(won.before, ANA), won.events, ANA, ARTISTS).announcements).toEqual([
    `Ben won ${artist} for $6.`,
  ]);
});
