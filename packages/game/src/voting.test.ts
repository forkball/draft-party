import { describe, expect, test } from "vitest";
import {
  ballotCandidates,
  ballotFormat,
  ballotSize,
  checkBallot,
  hidesNames,
  anonymize,
  anonymousLabel,
  anonymousOrder,
  placePoints,
  tallyVotes,
  type Pick,
  type TallyBallot,
  type TallyLineup,
} from "./index.ts";
import { deepFreeze } from "./testing.ts";

const player = (voter: string, ...ranking: string[]): TallyBallot => ({ ranking, voter });
const crowd = (...ranking: string[]): TallyBallot => ({ ranking, voter: null });

/** Lineups from `name: spent` pairs, in that order. */
const lineups = (spent: Record<string, number | undefined>): TallyLineup[] =>
  Object.entries(spent).flatMap(([playerId, value]) =>
    value === undefined ? [] : [{ playerId, spent: value }],
  );

/** The tally in the format a room of these lineups gets. */
const tally = (lineups: readonly TallyLineup[], ballots: readonly TallyBallot[]) =>
  tallyVotes(ballotFormat(lineups.length), lineups, ballots);

/** A pick's scores by lineup, best first, and how it was won. */
const summary = ({ standings, winners, tiebreak, ballots }: Pick) => ({
  scores: standings.map((s) => `${s.playerId}:${s.score}`).join(" "),
  winners,
  tiebreak,
  ballots,
});

describe("ballotFormat", () => {
  test.each([
    { count: 2, format: "head_to_head" },
    { count: 3, format: "ranked" },
    { count: 4, format: "ranked" },
    { count: 5, format: "top_picks" },
    { count: 8, format: "top_picks" },
  ])("$count lineups are $format", ({ count, format }) => {
    expect(ballotFormat(count)).toBe(format);
  });
});

describe("ballotSize and placePoints", () => {
  test.each([
    { format: "head_to_head", count: 2, size: 1, points: [1] },
    { format: "ranked", count: 4, size: 4, points: [4, 3, 2, 1] },
    { format: "ranked", count: 6, size: 6, points: [6, 5, 4, 3, 2, 1] },
    { format: "top_picks", count: 8, size: 3, points: [3, 2, 1] },
  ] as const)("$format with $count lineups", ({ format, count, size, points }) => {
    expect(ballotSize(format, count)).toBe(size);
    expect(points.map((_, index) => placePoints(format, index, count))).toEqual(points);
  });
});

describe("ballotCandidates", () => {
  const five = ["ana", "ben", "cal", "dee", "eve"];

  test("head-to-head: players get their opponent; the crowd gets both", () => {
    expect(ballotCandidates("head_to_head", ["ana", "ben"], "ben")).toEqual(["ana"]);
    expect(ballotCandidates("head_to_head", ["ana", "ben"], null)).toEqual(["ana", "ben"]);
  });

  test("ranked: everyone ranks every lineup, players their own included", () => {
    const three = ["ana", "ben", "cal"];
    expect(ballotCandidates("ranked", three, "ben")).toEqual(three);
    expect(ballotCandidates("ranked", three, null)).toEqual(three);
  });

  test("top picks: players pick from the others; the crowd from every lineup", () => {
    expect(ballotCandidates("top_picks", five, "cal")).toEqual(["ana", "ben", "dee", "eve"]);
    expect(ballotCandidates("top_picks", five, null)).toEqual(five);
  });
});

describe("checkBallot", () => {
  const two = ["ana", "ben"];
  const three = ["ana", "ben", "cal"];
  const four = ["ana", "ben", "cal", "dee"];
  const six = ["ana", "ben", "cal", "dee", "eve", "fay"];

  test.each([
    // Head-to-head: one pick.
    { lineups: two, voter: "ana", ranking: ["ben"], result: "ok" },
    { lineups: two, voter: null, ranking: ["ana"], result: "ok" },
    { lineups: two, voter: "ana", ranking: ["ana"], result: "own_lineup" },
    { lineups: two, voter: null, ranking: [], result: "incomplete_ranking" },
    { lineups: two, voter: null, ranking: ["ana", "ben"], result: "incomplete_ranking" },
    { lineups: two, voter: null, ranking: ["zed"], result: "incomplete_ranking" },
    // Ranked: players rank every lineup, their own included.
    { lineups: three, voter: "ana", ranking: ["cal", "ana", "ben"], result: "ok" },
    { lineups: three, voter: "ana", ranking: ["ana", "cal", "ben"], result: "ok" },
    { lineups: three, voter: "ana", ranking: ["cal", "ben"], result: "incomplete_ranking" },
    { lineups: three, voter: "ana", ranking: ["cal", "cal", "ana"], result: "incomplete_ranking" },
    { lineups: three, voter: "ana", ranking: ["cal", "zed", "ana"], result: "incomplete_ranking" },
    { lineups: four, voter: "dee", ranking: ["ben", "dee", "ana", "cal"], result: "ok" },
    { lineups: four, voter: "dee", ranking: ["ben", "ana", "cal"], result: "incomplete_ranking" },
    // Ranked: the crowd ranks every lineup.
    { lineups: three, voter: null, ranking: ["cal", "ana", "ben"], result: "ok" },
    { lineups: three, voter: null, ranking: ["cal", "ana"], result: "incomplete_ranking" },
    { lineups: four, voter: null, ranking: ["dee", "cal", "ben", "ana"], result: "ok" },
    {
      lineups: four,
      voter: null,
      ranking: ["dee", "cal", "ben", "ben"],
      result: "incomplete_ranking",
    },
    // Top picks: three lineups, never your own.
    { lineups: six, voter: "ana", ranking: ["fay", "ben", "cal"], result: "ok" },
    { lineups: six, voter: null, ranking: ["ana", "fay", "dee"], result: "ok" },
    { lineups: six, voter: "ana", ranking: ["ana", "ben", "cal"], result: "own_lineup" },
    { lineups: six, voter: null, ranking: ["ana", "fay"], result: "incomplete_ranking" },
    { lineups: six, voter: null, ranking: ["ana", "fay", "fay"], result: "incomplete_ranking" },
    { lineups: six, voter: null, ranking: ["ana", "fay", "zed"], result: "incomplete_ranking" },
    { lineups: six, voter: null, ranking: six, result: "incomplete_ranking" },
  ])("$voter ranking $ranking of $lineups: $result", ({ lineups, voter, ranking, result }) => {
    expect(checkBallot(ballotFormat(lineups.length), lineups, voter, ranking)).toBe(result);
  });
});

describe("tallyVotes", () => {
  test.each([
    {
      name: "head-to-head: most votes wins",
      lineups: { ana: 20, ben: 25 },
      ballots: [crowd("ben"), crowd("ben"), crowd("ana")],
      crowd: { scores: "ben:2 ana:1", winners: ["ben"], tiebreak: "none", ballots: 3 },
    },
    {
      name: "head-to-head: a tie goes to the lineup that spent less",
      lineups: { ana: 25, ben: 20 },
      ballots: [crowd("ana"), crowd("ana"), crowd("ana"), crowd("ben"), crowd("ben"), crowd("ben")],
      crowd: { scores: "ben:3 ana:3", winners: ["ben"], tiebreak: "spend", ballots: 6 },
    },
    {
      name: "head-to-head: a tie with equal spending is shared",
      lineups: { ana: 25, ben: 25 },
      ballots: [crowd("ana"), crowd("ben")],
      crowd: { scores: "ana:1 ben:1", winners: ["ana", "ben"], tiebreak: "shared", ballots: 2 },
    },
    {
      name: "ranked, 3 lineups: crowd ballots score 3, 2, 1",
      lineups: { ana: 20, ben: 20, cal: 20 },
      ballots: [crowd("cal", "ana", "ben"), crowd("ana", "cal", "ben")],
      crowd: {
        scores: "ana:5 cal:5 ben:2",
        winners: ["ana", "cal"],
        tiebreak: "shared",
        ballots: 2,
      },
    },
    {
      name: "ranked, 4 lineups: crowd ballots score 4, 3, 2, 1",
      lineups: { ana: 20, ben: 21, cal: 22, dee: 23 },
      ballots: [crowd("dee", "cal", "ben", "ana"), crowd("cal", "dee", "ana", "ben")],
      crowd: { scores: "cal:7 dee:7 ana:3 ben:3", winners: ["cal"], tiebreak: "spend", ballots: 2 },
    },
  ])("$name", ({ lineups: spent, ballots, crowd }) => {
    expect(summary(tally(lineups(spent), ballots))).toEqual(crowd);
  });

  test("ranked, 3 lineups: players' ballots score by place, like the crowd's, and their own place scores nothing", () => {
    const result = tally(lineups({ ana: 20, ben: 18, cal: 19 }), [
      player("ana", "cal", "ben", "ana"),
      player("ben", "cal", "ana", "ben"),
      player("cal", "ana", "ben", "cal"),
    ]);
    expect(summary(result)).toEqual({
      scores: "cal:6 ana:5 ben:4",
      winners: ["cal"],
      tiebreak: "none",
      ballots: 3,
    });
  });

  test("counts how many ballots put each lineup in each place", () => {
    const result = tally(lineups({ ana: 20, ben: 18, cal: 19 }), [
      player("ana", "cal", "ben", "ana"),
      player("ben", "cal", "ana", "ben"),
      crowd("ben", "cal", "ana"),
    ]);
    expect(Object.fromEntries(result.standings.map((s) => [s.playerId, s.places]))).toEqual({
      cal: [2, 1, 0],
      ben: [1, 1, 0],
      ana: [0, 1, 1],
    });
  });

  test("ranked, 4 lineups: players' ballots score 4, 3, 2 with their own lineup last", () => {
    const result = tally(lineups({ ana: 20, ben: 20, cal: 20, dee: 20 }), [
      player("ana", "ben", "cal", "dee", "ana"),
      player("ben", "ana", "dee", "cal", "ben"),
      player("cal", "ben", "dee", "ana", "cal"),
      player("dee", "ben", "cal", "ana", "dee"),
    ]);
    expect(summary(result)).toEqual({
      scores: "ben:12 ana:8 cal:8 dee:8",
      winners: ["ben"],
      tiebreak: "none",
      ballots: 4,
    });
  });

  test("ranked: the points of a player's own place go to nobody", () => {
    // Ana ranks herself 2nd, so Cal gets 3rd place's 2 points, and Dee 4th's 1.
    const result = tally(lineups({ ana: 20, ben: 21, cal: 22, dee: 23 }), [
      player("ana", "ben", "ana", "cal", "dee"),
    ]);
    expect(summary(result).scores).toBe("ben:4 cal:2 dee:1 ana:0");
    expect(result.standings.find((s) => s.playerId === "ana")!.places).toEqual([0, 0, 0, 0]);
  });

  test("ranked: a player's ballot without their own lineup scores as if it were last", () => {
    const result = tally(lineups({ ana: 20, ben: 21, cal: 22 }), [player("ana", "cal", "ben")]);
    expect(summary(result).scores).toBe("cal:3 ben:2 ana:0");
  });

  test("top picks: ballots score 3, 2, 1, and the lineups left off score nothing", () => {
    const result = tally(lineups({ ana: 20, ben: 21, cal: 22, dee: 23, eve: 24 }), [
      player("ana", "cal", "ben", "eve"),
      player("ben", "cal", "ana", "dee"),
      crowd("ben", "cal", "ana"),
    ]);
    expect(summary(result)).toEqual({
      scores: "cal:8 ben:5 ana:3 dee:1 eve:1",
      winners: ["cal"],
      tiebreak: "none",
      ballots: 3,
    });
    expect(Object.fromEntries(result.standings.map((s) => [s.playerId, s.places]))).toEqual({
      cal: [2, 1, 0],
      ben: [1, 1, 0],
      ana: [0, 1, 1],
      dee: [0, 0, 1],
      eve: [0, 0, 1],
    });
  });

  test("a big room voted in full keeps its ranked scores", () => {
    const five = lineups({ ana: 20, ben: 21, cal: 22, dee: 23, eve: 24 });
    const result = tallyVotes("ranked", five, [crowd("eve", "dee", "cal", "ben", "ana")]);
    expect(summary(result).scores).toBe("eve:5 dee:4 cal:3 ben:2 ana:1");
    expect(result.standings[0]!.places).toEqual([1, 0, 0, 0, 0]);
  });

  test("counts the players' and the crowd's ballots together", () => {
    const result = tally(lineups({ ana: 20, ben: 20 }), [
      player("ana", "ben"),
      crowd("ana"),
      crowd("ana"),
      crowd("ben"),
    ]);
    expect(summary(result)).toEqual({
      scores: "ana:2 ben:2",
      winners: ["ana", "ben"],
      tiebreak: "shared",
      ballots: 4,
    });
  });

  test("two players who both skip is a tie, decided by spend", () => {
    const result = tally(lineups({ ana: 30, ben: 27 }), []);
    expect(summary(result)).toEqual({
      scores: "ben:0 ana:0",
      winners: ["ben"],
      tiebreak: "spend",
      ballots: 0,
    });
  });

  test("two players who both skip, having spent the same, share the win", () => {
    const result = tally(lineups({ ana: 30, ben: 30 }), []);
    expect(result.winners).toEqual(["ana", "ben"]);
    expect(result.tiebreak).toBe("shared");
  });

  test("a spend tiebreak only counts lineups tied on the top score", () => {
    // Ben spent least of all, but he isn't tied for the lead.
    const result = tally(lineups({ ana: 25, ben: 5, cal: 20 }), [
      crowd("ana", "cal", "ben"),
      crowd("cal", "ana", "ben"),
    ]);
    expect(summary(result)).toMatchObject({ winners: ["cal"], tiebreak: "spend" });
  });

  test("ignores entries that aren't lineups", () => {
    const result = tally(lineups({ ana: 20, ben: 20 }), [crowd("zed"), crowd("ana")]);
    expect(summary(result)).toMatchObject({ scores: "ana:1 ben:0", winners: ["ana"] });
  });

  test("standings carry each lineup's spend", () => {
    const result = tally(lineups({ ana: 12, ben: 9 }), [crowd("ana")]);
    expect(result.standings).toEqual([
      { playerId: "ana", spent: 12, score: 1, places: [1] },
      { playerId: "ben", spent: 9, score: 0, places: [0] },
    ]);
  });

  test("doesn't mutate its input", () => {
    const input = deepFreeze({
      lineups: lineups({ ana: 20, ben: 20, cal: 20 }),
      ballots: [player("ana", "cal", "ben", "ana"), crowd("ben", "ana", "cal")],
    });
    expect(() => tally(input.lineups, input.ballots)).not.toThrow();
  });
});

describe("anonymousOrder", () => {
  const ids = ["p-ana", "p-ben", "p-cal", "p-dee"];

  test("is the same every time for a room, whatever order the lineups come in", () => {
    const order = anonymousOrder("room-1", ids);
    expect([...order].sort()).toEqual(ids);
    expect(anonymousOrder("room-1", [...ids].reverse())).toEqual(order);
  });

  test("isn't the draft order in every room", () => {
    const orders = new Set(
      Array.from({ length: 20 }, (_, i) => anonymousOrder(`room-${i}`, ids).join()),
    );
    expect(orders.size).toBeGreaterThan(1);
  });

  test("labels lineups A, B, C", () => {
    expect([0, 1, 2].map(anonymousLabel)).toEqual(["Lineup A", "Lineup B", "Lineup C"]);
  });
});

describe("anonymize", () => {
  const lineups = [
    { playerId: "p-ana", displayName: "Ana", color: "red", spent: 40 },
    { playerId: "p-ben", displayName: "Ben", color: "blue", spent: 55 },
  ];

  test("labels each lineup in the room's anonymous order, without its color", () => {
    const shown = anonymize("room-1", lineups);
    expect(shown.map((lineup) => lineup.playerId)).toEqual(
      anonymousOrder(
        "room-1",
        lineups.map((lineup) => lineup.playerId),
      ),
    );
    expect(shown.map((lineup) => [lineup.displayName, lineup.color])).toEqual([
      ["Lineup A", null],
      ["Lineup B", null],
    ]);
  });

  test("keeps everything else", () => {
    const shown = anonymize("room-1", lineups);
    expect(shown.find((lineup) => lineup.playerId === "p-ben")?.spent).toBe(55);
  });

  test("goes by a lineup's own name, and letters only the unnamed ones", () => {
    const named = [
      { playerId: "p-ana", displayName: "Ana", color: "red", lineupName: null },
      { playerId: "p-ben", displayName: "Ben", color: "blue", lineupName: "Bentoberfest" },
      { playerId: "p-cal", displayName: "Cal", color: "green", lineupName: null },
    ];
    const shown = anonymize("room-1", named);
    expect(shown.find((lineup) => lineup.playerId === "p-ben")).toMatchObject({
      displayName: "Bentoberfest",
      lineupName: null,
      color: null,
    });
    expect(
      shown.filter((lineup) => lineup.playerId !== "p-ben").map((lineup) => lineup.displayName),
    ).toEqual(["Lineup A", "Lineup B"]);
  });
});

describe("hidesNames", () => {
  test("hides who drafted which from everyone but the players while voting is open", () => {
    expect(hidesNames({ votingOpen: true, isPlayer: false })).toBe(true);
    expect(hidesNames({ votingOpen: true, isPlayer: true })).toBe(false);
  });

  test("shows them to everyone once voting is over", () => {
    expect(hidesNames({ votingOpen: false, isPlayer: false })).toBe(false);
  });
});
