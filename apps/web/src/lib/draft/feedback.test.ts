import { expect, test } from "vitest";
import { describeUpdate } from "./feedback.ts";
import {
  act,
  alone,
  ANA,
  ARTISTS,
  BEN,
  CAL,
  holding,
  lotBreak,
  outbid,
  skipped,
  viewOf,
} from "../fixtures/draft.ts";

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

test("announces a skip, and an artist nobody wanted", () => {
  const first = skipped();
  expect(
    describeUpdate(viewOf(first.before, BEN), first.events, BEN, ARTISTS).announcements,
  ).toEqual(["Ana skipped. Bidding starts at $1."]);

  const last = act(first, { type: "tick" }, first.state.lot!.deadline);
  const artist = ARTISTS[first.state.lot!.artistId]!.name;
  expect(describeUpdate(viewOf(last.before, ANA), last.events, ANA, ARTISTS).announcements).toEqual(
    [`Nobody wanted ${artist}, so the next artist comes up.`],
  );
});

test("a skip that drops the artist doesn't announce any bidding", () => {
  const moment = alone();
  const dropped = act(moment, { type: "skip", playerId: ANA }, moment.now + 1000);
  const artist = ARTISTS[moment.state.lot!.artistId]!.name;
  expect(describeUpdate(viewOf(dropped.before, BEN), dropped.events, BEN, ARTISTS)).toEqual({
    announcements: ["Ana skipped.", `Nobody wanted ${artist}, so the next artist comes up.`],
    outbid: false,
    skip: "Ana skipped.",
  });
});

test("someone else's skip is flashed, and your own isn't", () => {
  const { before, events } = skipped();
  expect(describeUpdate(viewOf(before, BEN), events, BEN, ARTISTS).skip).toBe(
    "Ana skipped. Bidding starts at $1.",
  );
  expect(describeUpdate(viewOf(before, ANA), events, ANA, ARTISTS).skip).toBeUndefined();
});

test("announces a restart", () => {
  const resumed = act(holding(), { type: "resume", graceMs: 5000 });
  expect(describeUpdate(viewOf(resumed.before, ANA), resumed.events, ANA, ARTISTS)).toEqual({
    announcements: ["The server restarted. The countdown picks up from here."],
    outbid: false,
  });
});
