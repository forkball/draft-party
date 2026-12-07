import type { Pick } from "@draft/api";
import { describe, expect, test } from "vitest";
import {
  ordinal,
  move,
  pointsFor,
  pointsRule,
  scoreLabel,
  tiebreakNote,
  shortestWindowHours,
  timeLeft,
  voteCount,
} from "./ballot.ts";

test("points go 1 for last place, then up", () => {
  expect([0, 1, 2].map((i) => pointsFor(i, 3))).toEqual([3, 2, 1]);
});

test.each([
  { places: 3, lineups: 3, rule: "Your 1st choice gets 3 points, your 2nd 2 and your 3rd 1." },
  // A player's ballot, without their own lineup: the places are worth the same.
  { places: 2, lineups: 3, rule: "Your 1st choice gets 3 points, your 2nd 2." },
  { places: 3, lineups: 4, rule: "Your 1st choice gets 4 points, your 2nd 3 and your 3rd 2." },
  // Past 3 places, it stops listing them.
  {
    places: 4,
    lineups: 4,
    rule: "Your 1st choice gets 4 points, your 2nd 3, and so on down to 1.",
  },
  {
    places: 7,
    lineups: 8,
    rule: "Your 1st choice gets 8 points, your 2nd 7, and so on down to 2.",
  },
])(
  "explains the points on a ballot of $places in a room of $lineups",
  ({ places, lineups, rule }) => {
    expect(pointsRule(places, lineups)).toBe(rule);
  },
);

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
    { ms: 400, text: "1 second left" },
    { ms: 10_000, text: "10 seconds left" },
    { ms: 59_999, text: "60 seconds left" },
    { ms: 60_000, text: "1 minute left" },
    { ms: 59 * 60_000, text: "59 minutes left" },
    { ms: 60 * 60_000, text: "1 hour left" },
    { ms: 47 * 3_600_000, text: "47 hours left" },
    { ms: 72 * 3_600_000, text: "3 days left" },
  ])("$ms ms before closing: $text", ({ ms, text }) => {
    expect(before(ms)).toBe(text);
  });
});

describe("shortestWindowHours", () => {
  const ended = "2026-11-19T12:00:00Z";
  const after = (ms: number) => shortestWindowHours(ended, Date.parse(ended) + ms);
  test.each([
    { ms: 0, hours: 1 },
    { ms: 59 * 60_000, hours: 1 },
    // Exactly 1 hour in, a 1-hour window ends now, which has passed.
    { ms: 3_600_000, hours: 2 },
    { ms: 25.5 * 3_600_000, hours: 26 },
  ])("$ms ms after the draft: at least $hours", ({ ms, hours }) => {
    expect(after(ms)).toBe(hours);
  });
});

describe("tiebreakNote", () => {
  const pick = (tiebreak: Pick["tiebreak"], winners: string[]): Pick => ({
    ballots: 2,
    standings: [],
    winners,
    tiebreak,
  });
  test("says nothing without a tie", () => {
    expect(tiebreakNote(pick("none", ["a"]))).toBeNull();
  });
  test("explains a spend tiebreak", () => {
    expect(tiebreakNote(pick("spend", ["b"]))).toBe(
      "Tied at the top, so the lineup that spent less wins.",
    );
  });
  test("explains a shared win", () => {
    expect(tiebreakNote(pick("shared", ["a", "b"]))).toBe(
      "Tied at the top, and they spent the same, so they share the win.",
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
