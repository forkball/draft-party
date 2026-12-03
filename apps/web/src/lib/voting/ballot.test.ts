import type { Pick } from "@draft/api";
import { describe, expect, test } from "vitest";
import {
  finishOf,
  hasShortBallots,
  listNames,
  ordinal,
  move,
  pointsFor,
  pointsRule,
  scoreLabel,
  tiebreakNote,
  timeLeft,
  voteCount,
  yourPickNote,
} from "./ballot.ts";

test("points go 1 for last place, then up", () => {
  expect([0, 1, 2].map((i) => pointsFor(i, 3))).toEqual([3, 2, 1]);
});

test.each([
  { count: 2, rule: "Your 1st choice gets 2 points, your 2nd 1." },
  { count: 3, rule: "Your 1st choice gets 3 points, your 2nd 2 and your 3rd 1." },
  { count: 4, rule: "Your 1st choice gets 4 points, your 2nd 3, your 3rd 2 and your 4th 1." },
])("explains the points on a ballot of $count", ({ count, rule }) => {
  expect(pointsRule(count)).toBe(rule);
});

test("counts votes", () => {
  expect([0, 1, 4].map(voteCount)).toEqual(["0 votes", "1 vote", "4 votes"]);
});

test.each([
  { score: 1, format: "head_to_head", label: "1 vote" },
  { score: 3, format: "head_to_head", label: "3 votes" },
  { score: 0, format: "ranked", label: "0 points" },
  { score: 1, format: "ranked", label: "1 point" },
] as const)("$score in $format is $label", ({ score, format, label }) => {
  expect(scoreLabel(score, format)).toBe(label);
});

describe("timeLeft", () => {
  const closes = "2026-11-19T12:00:00Z";
  const before = (ms: number) => timeLeft(closes, Date.parse(closes) - ms);
  test.each([
    { ms: 0, text: "Voting has closed" },
    { ms: -1, text: "Voting has closed" },
    { ms: 30_000, text: "Less than a minute left" },
    { ms: 60_000, text: "1 minute left" },
    { ms: 59 * 60_000, text: "59 minutes left" },
    { ms: 60 * 60_000, text: "1 hour left" },
    { ms: 47 * 3_600_000, text: "47 hours left" },
    { ms: 72 * 3_600_000, text: "3 days left" },
  ])("$ms ms before closing: $text", ({ ms, text }) => {
    expect(before(ms)).toBe(text);
  });
});

test("lists names in a sentence", () => {
  expect(listNames([])).toBe("");
  expect(listNames(["Ana"])).toBe("Ana");
  expect(listNames(["Ana", "Ben"])).toBe("Ana and Ben");
  expect(listNames(["Ana", "Ben", "Cal"])).toBe("Ana, Ben and Cal");
});

describe("tiebreakNote", () => {
  const names: Record<string, string> = { a: "Ana", b: "Ben" };
  const pick = (tiebreak: Pick["tiebreak"], winners: string[]): Pick => ({
    ballots: 2,
    standings: [],
    winners,
    tiebreak,
  });
  test("says nothing without a tie", () => {
    expect(tiebreakNote(pick("none", ["a"]), (id) => names[id]!)).toBeNull();
  });
  test("explains a spend tiebreak", () => {
    expect(tiebreakNote(pick("spend", ["b"]), (id) => names[id]!)).toBe(
      "Tied at the top, so the lineup that spent less wins: Ben.",
    );
  });
  test("explains a shared win", () => {
    expect(tiebreakNote(pick("shared", ["a", "b"]), (id) => names[id]!)).toBe(
      "Tied at the top, and they spent the same, so Ana and Ben share the win.",
    );
  });
});

test("move reorders without changing the input", () => {
  const items = ["a", "b", "c"];
  expect(move(items, 0, 2)).toEqual(["b", "c", "a"]);
  expect(move(items, 2, 0)).toEqual(["c", "a", "b"]);
  expect(move(items, 1, 5)).toEqual(["a", "c", "b"]);
  expect(items).toEqual(["a", "b", "c"]);
});

test("ordinals", () => {
  expect([1, 2, 3, 4, 11, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "21st"]);
});

describe("after the vote", () => {
  const standing = (playerId: string, score: number, places: number[], spent = 20) => ({
    playerId,
    score,
    spent,
    places,
  });
  // Crowd ballots only: 3, 2, 1 points a place.
  const full: Pick = {
    ballots: 2,
    standings: [
      standing("cal", 5, [1, 1, 0]),
      standing("ana", 4, [1, 0, 1]),
      standing("ben", 3, [0, 1, 1]),
    ],
    winners: ["cal"],
    tiebreak: "none",
  };
  const name = (id: string) => id[0]!.toUpperCase() + id.slice(1);

  test("says where your top pick finished", () => {
    expect(yourPickNote(full, ["cal", "ana", "ben"], "ranked", name)).toBe(
      "Your 1st choice, Cal, won.",
    );
    expect(yourPickNote(full, ["ben", "ana", "cal"], "ranked", name)).toBe(
      "Your 1st choice, Ben, finished 3rd.",
    );
    expect(yourPickNote(full, ["ana"], "head_to_head", name)).toBe(
      "You voted for Ana, who finished 2nd.",
    );
    expect(yourPickNote(full, [], "ranked", name)).toBeNull();
  });

  test("lineups level on score and spend share a place", () => {
    const level: Pick = {
      ...full,
      standings: [
        standing("cal", 5, [1, 1, 0]),
        standing("ana", 3, [0, 1, 1]),
        standing("ben", 3, [1, 0, 1]),
      ],
    };
    expect(finishOf(level, "ben")).toBe(2);
  });

  test("notices ballots that don't rank every lineup", () => {
    expect(hasShortBallots(full)).toBe(false);
    // One player's ballot: Cal 1st (2 points), Ana 2nd (1 point).
    const player: Pick = {
      ...full,
      ballots: 1,
      standings: [
        standing("cal", 2, [1, 0, 0]),
        standing("ana", 1, [0, 1, 0]),
        standing("ben", 0, [0, 0, 0]),
      ],
    };
    expect(hasShortBallots(player)).toBe(true);
  });
});
