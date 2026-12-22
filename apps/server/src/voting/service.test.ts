import { randomUUID } from "node:crypto";
import type { BallotFormat, RoomSettingsPatch } from "@draft/api";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import type { RoomService } from "../rooms/service.ts";
import { RoomEvents } from "../shared/room-events.ts";
import { testCatalog } from "../test/catalog.ts";
import { finishDraft, votingServices } from "../test/voting.ts";
import type { VotingError } from "./errors.ts";
import { FINISHED_ROOMS_LIMIT, type VotingService } from "./service.ts";
import { fail } from "../shared/result.ts";
import { value } from "../test/result.ts";

const failure = fail<VotingError>;

const HOUR = 3_600_000;
/** When the drafts in these tests finish. */
const DONE = Date.parse("2026-11-18T12:00:00Z");

describeWithDatabase("voting service", () => {
  const db = useTestDatabase();
  let now: number;
  let rooms: RoomService;
  let voting: VotingService;
  let changed: string[] = [];

  beforeAll(() => {
    const events = new RoomEvents();
    events.on("roomChanged", (code) => changed.push(code));
    const clock = () => now;
    // 10 artists a tier, enough for a room of 5.
    ({ rooms, voting } = votingServices(db.pool, clock, events, testCatalog(50)));
  });
  beforeEach(() => {
    now = DONE + HOUR;
  });

  /**
   * A room of 2–5 players whose draft has finished: Ana (the owner), Ben, Cal,
   * Dee and Eve, in that draft order's IDs. Each spent the amount given, by name.
   * `format` stands in for a room whose format was fixed under earlier rules.
   */
  async function voted(
    count: 2 | 3 | 4 | 5,
    settings: RoomSettingsPatch = {},
    spent: Partial<Record<"ana" | "ben" | "cal" | "dee" | "eve", number>> = {},
    format?: BallotFormat,
  ) {
    const names = (["ana", "ben", "cal", "dee", "eve"] as const).slice(0, count);
    const ids = Object.fromEntries(names.map((name) => [name, randomUUID()])) as Record<
      (typeof names)[number],
      string
    >;
    const { code } = value(
      await rooms.createRoom(ids.ana, "Ana", { maxPlayers: Math.max(count, 4), ...settings }),
    );
    for (const name of names.slice(1)) {
      value(await rooms.joinRoom(code, ids[name], name[0]!.toUpperCase() + name.slice(1)));
    }
    await finishDraft(db.pool, rooms, {
      code,
      ownerId: ids.ana,
      spent: Object.fromEntries(names.map((name) => [ids[name], spent[name] ?? 20])),
      completedAt: DONE,
      format,
    });
    changed = [];
    return { code, ...ids, outsider: randomUUID() };
  }

  const ballotCount = async (code: string) => {
    const { rows } = await db.pool.query<{ count: number }>(
      "select count(*)::int as count from ballots b join rooms r on r.id = b.room_id where r.code = $1",
      [code],
    );
    return rows[0]!.count;
  };

  describe("getBallot", () => {
    test("a player in a 2-player room gets a head-to-head ballot with only their opponent", async () => {
      const { code, ana, ben } = await voted(2);
      expect(value(await voting.getBallot(code, ana))).toEqual({
        serverNow: now,
        voting: {
          format: "head_to_head",
          audience: "players",
          visibility: "private",
          windowHours: 24,
          opensAt: new Date(DONE).toISOString(),
          naming: false,
          closesAt: new Date(DONE + 24 * HOUR).toISOString(),
          closed: false,
        },
        anonymous: false,
        lineups: expect.arrayContaining([
          { playerId: ana, displayName: "Ana", color: "blue", lineupName: null },
          { playerId: ben, displayName: "Ben", color: "orange", lineupName: null },
        ]),
        you: {
          voterKind: "player",
          candidates: [ben],
          lineup: ana,
          ballot: null,
          abstained: false,
          opponentConceded: false,
          signedOutPlayer: false,
        },
      });
    });

    test("lists the lineups in draft order", async () => {
      const { code, ana } = await voted(4);
      const ballot = value(await voting.getBallot(code, ana));
      const { rows } = await db.pool.query<{ player_id: string }>(
        `select player_id from room_players p join rooms r on r.id = p.room_id
         where r.code = $1 order by draft_position`,
        [code],
      );
      expect(ballot.lineups.map((lineup) => lineup.playerId)).toEqual(rows.map((r) => r.player_id));
    });

    test("while voting is open, hides the players' names and colors from everyone but the players", async () => {
      const { code, ana, ben, cal, outsider } = await voted(3, { votingAudience: "link" });
      const players = value(await voting.getBallot(code, ben));
      expect(players.anonymous).toBe(false);
      const names = players.lineups.map((lineup) => lineup.displayName);
      expect([...names].sort()).toEqual(["Ana", "Ben", "Cal"]);

      for (const viewer of [outsider, null]) {
        const ballot = value(await voting.getBallot(code, viewer));
        expect(ballot.anonymous).toBe(true);
        expect(ballot.lineups.map((lineup) => lineup.displayName)).toEqual([
          "Lineup A",
          "Lineup B",
          "Lineup C",
        ]);
        expect(ballot.lineups.map((lineup) => lineup.color)).toEqual([null, null, null]);
        expect(ballot.lineups.map((lineup) => lineup.playerId).sort()).toEqual(
          [ana, ben, cal].sort(),
        );
        // The ballot starts in label order, not draft order.
        expect(ballot.you.candidates).toEqual(ballot.lineups.map((lineup) => lineup.playerId));
      }
      // The same labels every time.
      expect(value(await voting.getBallot(code, outsider)).lineups).toEqual(
        value(await voting.getBallot(code, null)).lineups,
      );

      value(await voting.closeVoting(code, ana));
      const closed = value(await voting.getBallot(code, outsider));
      expect(closed.anonymous).toBe(false);
      // Back in draft order, with names.
      expect(closed.lineups.map((lineup) => lineup.displayName)).toEqual(names);
      expect(closed.lineups.map((lineup) => lineup.color).sort()).toEqual([
        "blue",
        "green",
        "orange",
      ]);
    });

    test("a player in a bigger room ranks every lineup, their own included", async () => {
      const { code, ana, ben, cal, dee } = await voted(4);
      const ballot = value(await voting.getBallot(code, cal));
      expect(ballot.voting.format).toBe("ranked");
      expect([...ballot.you.candidates].sort()).toEqual([ana, ben, cal, dee].sort());
      expect(ballot.you.lineup).toBe(cal);
    });

    test("outsiders can't vote when only the players do", async () => {
      const { code, outsider } = await voted(3);
      expect(value(await voting.getBallot(code, outsider)).you).toEqual({
        voterKind: null,
        candidates: [],
        lineup: null,
        ballot: null,
        abstained: false,
        opponentConceded: false,
        signedOutPlayer: false,
      });
      expect(value(await voting.getBallot(code, null)).you.voterKind).toBeNull();
    });

    test.each(["link", "public"] as const)(
      "outsiders, with or without a token, rank every lineup when the audience is %s",
      async (audience) => {
        const { code, ana, ben, cal, outsider } = await voted(3, { votingAudience: audience });
        for (const viewer of [outsider, null]) {
          const { you } = value(await voting.getBallot(code, viewer));
          expect(you.voterKind).toBe("crowd");
          expect([...you.candidates].sort()).toEqual([ana, ben, cal].sort());
        }
      },
    );

    test("includes your ballot once you've voted", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.submitBallot(code, ana, [ben]));
      expect(value(await voting.getBallot(code, ana)).you.ballot).toEqual({
        ranking: [ben],
        createdAt: new Date(now).toISOString(),
      });
      expect(value(await voting.getBallot(code, ben)).you.ballot).toBeNull();
    });

    test("once a player concedes, their opponent has nothing left to vote on", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.submitBallot(code, ana, [ben]));
      expect(value(await voting.getBallot(code, ben)).you).toEqual({
        voterKind: "player",
        candidates: [ana],
        lineup: ben,
        ballot: null,
        abstained: false,
        opponentConceded: true,
        signedOutPlayer: false,
      });
      expect(value(await voting.getBallot(code, ana)).you.opponentConceded).toBe(false);
    });

    test("a concession only settles head-to-head rooms", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.submitBallot(code, ana, [ben, cal, ana]));
      const { you } = value(await voting.getBallot(code, ben));
      expect(you.opponentConceded).toBe(false);
      expect([...you.candidates].sort()).toEqual([ana, ben, cal].sort());
    });

    test("says when voting has closed", async () => {
      const { code, ana } = await voted(2);
      now = DONE + 24 * HOUR;
      expect(value(await voting.getBallot(code, ana)).voting.closed).toBe(true);
    });

    test("fails for a room that's still in the lobby, or doesn't exist", async () => {
      const { code } = value(await rooms.createRoom(randomUUID(), "Ana"));
      expect(await voting.getBallot(code, null)).toEqual(failure("voting_not_open"));
      expect(await voting.getBallot("ZZZZZZ", null)).toEqual(failure("room_not_found"));
    });
  });

  describe("submitBallot", () => {
    test("a player votes for their opponent", async () => {
      const { code, ana, ben } = await voted(2);
      expect(value(await voting.submitBallot(code, ana, [ben]))).toEqual({
        ranking: [ben],
        createdAt: new Date(now).toISOString(),
      });
      expect(await ballotCount(code)).toBe(1);
    });

    test("a player ranks every lineup, and their own place scores nothing", async () => {
      const { code, ana, ben, cal } = await voted(3);
      expect((await voting.submitBallot(code, ana, [ana, cal, ben])).ok).toBe(true);
      value(await voting.closeVoting(code, ana));
      // Ana ranked herself 1st, so Cal gets 2nd place's 2 points and Ben 3rd's 1.
      expect(value(await voting.getVotes(code, ana)).tally?.standings).toMatchObject([
        { playerId: cal, score: 2 },
        { playerId: ben, score: 1 },
        { playerId: ana, score: 0, places: [0, 0, 0] },
      ]);
    });

    test("5 players: each picks their top 3 of the others, scored 3, 2, 1", async () => {
      const { code, ana, ben, cal, dee, eve, outsider } = await voted(
        5,
        { votingAudience: "link" },
        // Dee and Eve tie on points, and Dee spent less.
        { dee: 18, eve: 19 },
      );
      const ballot = value(await voting.getBallot(code, ana));
      expect(ballot.voting.format).toBe("top_picks");
      expect([...ballot.you.candidates].sort()).toEqual([ben, cal, dee, eve].sort());
      expect(value(await voting.getBallot(code, outsider)).you.candidates).toHaveLength(5);

      value(await voting.submitBallot(code, ana, [cal, ben, eve]));
      value(await voting.submitBallot(code, outsider, [ana, cal, dee]));
      value(await voting.closeVoting(code, ana));
      expect(value(await voting.getVotes(code, ana)).tally?.standings).toMatchObject([
        { playerId: cal, score: 5, places: [1, 1, 0] },
        { playerId: ana, score: 3, places: [1, 0, 0] },
        { playerId: ben, score: 2, places: [0, 1, 0] },
        { playerId: dee, score: 1, places: [0, 0, 1] },
        { playerId: eve, score: 1, places: [0, 0, 1] },
      ]);
    });

    test.each([
      {
        name: "their own lineup",
        ranking: (ids: Ids5) => [ids.ana, ids.ben, ids.cal],
        error: "own_lineup",
      },
      {
        name: "only two lineups",
        ranking: (ids: Ids5) => [ids.ben, ids.cal],
        error: "incomplete_ranking",
      },
      {
        name: "every lineup ranked",
        ranking: (ids: Ids5) => [ids.ben, ids.cal, ids.dee, ids.eve],
        error: "incomplete_ranking",
      },
    ] as const)("top picks: rejects a player's ballot with $name", async ({ ranking, error }) => {
      const ids = await voted(5);
      expect(await voting.submitBallot(ids.code, ids.ana, ranking(ids))).toEqual(failure(error));
    });

    test("a big room whose vote was fixed as ranked is still ranked in full", async () => {
      const { code, ana, ben, cal, dee, eve } = await voted(5, {}, {}, "ranked");
      expect(value(await voting.getBallot(code, ana)).voting.format).toBe("ranked");
      expect(await voting.submitBallot(code, ana, [ben, cal, dee])).toEqual(
        failure("incomplete_ranking"),
      );
      value(await voting.submitBallot(code, ana, [eve, dee, cal, ben, ana]));
      value(await voting.closeVoting(code, ana));
      expect(value(await voting.getVotes(code, ana)).tally?.standings[0]).toMatchObject({
        playerId: eve,
        score: 5,
      });
    });

    test("head-to-head: rejects a player's vote for their own lineup", async () => {
      const { code, ana } = await voted(2);
      expect(await voting.submitBallot(code, ana, [ana])).toEqual(failure("own_lineup"));
    });

    test.each([
      {
        name: "their own lineup left out",
        ranking: (ids: Ids) => [ids.ben, ids.cal],
        error: "incomplete_ranking",
      },
      { name: "too few lineups", ranking: (ids: Ids) => [ids.ben], error: "incomplete_ranking" },
      {
        name: "a lineup twice",
        ranking: (ids: Ids) => [ids.ben, ids.ben, ids.ana],
        error: "incomplete_ranking",
      },
      {
        name: "someone who isn't in the room",
        ranking: (ids: Ids) => [ids.ben, ids.outsider, ids.ana],
        error: "incomplete_ranking",
      },
    ] as const)("rejects a player's ballot with $name", async ({ ranking, error }) => {
      const ids = await voted(3);
      expect(await voting.submitBallot(ids.code, ids.ana, ranking(ids))).toEqual(failure(error));
      expect(await ballotCount(ids.code)).toBe(0);
    });

    test("a player can't vote once their opponent has conceded", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.submitBallot(code, ana, [ben]));
      expect(await voting.submitBallot(code, ben, [ana])).toEqual(failure("opponent_conceded"));
      expect(await ballotCount(code)).toBe(1);
    });

    test("the crowd still votes after a concession", async () => {
      const { code, ana, ben, outsider } = await voted(2, { votingAudience: "link" });
      value(await voting.submitBallot(code, ana, [ben]));
      expect((await voting.submitBallot(code, outsider, [ana])).ok).toBe(true);
    });

    test("an outsider can't vote when only the players do", async () => {
      const { code, ana, outsider } = await voted(2);
      expect(await voting.submitBallot(code, outsider, [ana])).toEqual(failure("not_eligible"));
    });

    test.each(["link", "public"] as const)(
      "an outsider ranks every lineup when the audience is %s",
      async (audience) => {
        const { code, ana, ben, cal, outsider } = await voted(3, { votingAudience: audience });
        expect(await voting.submitBallot(code, outsider, [cal, ben])).toEqual(
          failure("incomplete_ranking"),
        );
        expect((await voting.submitBallot(code, outsider, [cal, ana, ben])).ok).toBe(true);
      },
    );

    test("ballots are final: a second one fails and leaves the first", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.submitBallot(code, ana, [cal, ben, ana]));
      expect(await voting.submitBallot(code, ana, [ben, cal, ana])).toEqual(
        failure("already_voted"),
      );
      expect(value(await voting.getBallot(code, ana)).you.ballot?.ranking).toEqual([cal, ben, ana]);
    });

    test("two ballots from the same voter at once store exactly one", async () => {
      const { code, ana, ben, cal } = await voted(3);
      const results = await Promise.all([
        voting.submitBallot(code, ana, [cal, ben, ana]),
        voting.submitBallot(code, ana, [ben, cal, ana]),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok)).toEqual([failure("already_voted")]);
      expect(await ballotCount(code)).toBe(1);
    });

    test("fails once the window has run out", async () => {
      const { code, ana, ben } = await voted(2, { votingWindowHours: 2 });
      now = DONE + 2 * HOUR - 1;
      expect((await voting.submitBallot(code, ana, [ben])).ok).toBe(true);
      now = DONE + 2 * HOUR;
      expect(await voting.submitBallot(code, ben, [ana])).toEqual(failure("voting_closed"));
    });

    test("fails once the owner has closed voting", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.closeVoting(code, ana));
      expect(await voting.submitBallot(code, ben, [ana])).toEqual(failure("voting_closed"));
    });

    test("fails before the draft has finished", async () => {
      const ana = randomUUID();
      const { code } = value(await rooms.createRoom(ana, "Ana"));
      expect(await voting.submitBallot(code, ana, [randomUUID()])).toEqual(
        failure("voting_not_open"),
      );
    });
  });

  describe("abstain", () => {
    test("a player abstains: they see the live tallies, and it isn't counted", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.submitBallot(code, ben, [ana, cal, ben]));
      value(await voting.abstain(code, cal));

      expect(value(await voting.getBallot(code, cal)).you).toMatchObject({
        ballot: null,
        abstained: true,
      });
      expect(value(await voting.getBallot(code, ana)).you.abstained).toBe(false);
      const votes = value(await voting.getVotes(code, cal));
      expect(votes.ballots).toBe(1);
      expect(votes.tally?.ballots).toBe(1);
    });

    test("abstaining again changes nothing", async () => {
      const { code, ana } = await voted(3);
      value(await voting.abstain(code, ana));
      expect(await voting.abstain(code, ana)).toEqual({ ok: true, value: undefined });
      expect(value(await voting.getBallot(code, ana)).you.abstained).toBe(true);
    });

    test("is final: a player who abstained can't vote afterwards", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.abstain(code, ana));
      expect(await voting.submitBallot(code, ana, [cal, ben, ana])).toEqual(
        failure("already_abstained"),
      );
      expect(value(await voting.getBallot(code, ana)).you).toMatchObject({
        ballot: null,
        abstained: true,
      });
      expect(await ballotCount(code)).toBe(0);
    });

    test("a player who has voted can't abstain, since ballots are final", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.submitBallot(code, ana, [cal, ben, ana]));
      expect(await voting.abstain(code, ana)).toEqual(failure("already_voted"));
      expect(value(await voting.getBallot(code, ana)).you.abstained).toBe(false);
    });

    test("the crowd can't abstain", async () => {
      const { code, outsider } = await voted(3, { votingAudience: "link" });
      expect(await voting.abstain(code, outsider)).toEqual(failure("not_eligible"));
    });

    test("head-to-head: abstaining isn't conceding, so the opponent can still vote", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.abstain(code, ana));
      expect(value(await voting.getBallot(code, ben)).you.opponentConceded).toBe(false);
      expect((await voting.submitBallot(code, ben, [ana])).ok).toBe(true);
    });

    test("head-to-head: there's nothing to abstain from once the opponent conceded", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.submitBallot(code, ana, [ben]));
      expect(await voting.abstain(code, ben)).toEqual(failure("opponent_conceded"));
    });

    test("fails once voting has closed", async () => {
      const { code, ana, ben } = await voted(3);
      value(await voting.closeVoting(code, ana));
      expect(await voting.abstain(code, ben)).toEqual(failure("voting_closed"));
    });
  });

  describe("a guest made when an account signed out of its browser", () => {
    test("can't vote with the crowd in that account's rooms, and is told why", async () => {
      const { code, ana, ben, cal } = await voted(3, { votingAudience: "link" });
      const guest = randomUUID();

      expect(value(await voting.getBallot(code, guest, ana)).you).toMatchObject({
        voterKind: null,
        candidates: [],
        signedOutPlayer: true,
      });
      expect(await voting.submitBallot(code, guest, [ana, ben, cal], ana)).toEqual(
        failure("not_eligible"),
      );
      expect(await ballotCount(code)).toBe(0);
    });

    test("votes with the crowd as usual in other rooms", async () => {
      const { code, ana, ben, cal } = await voted(3, { votingAudience: "link" });
      const guest = randomUUID();
      const stranger = randomUUID();

      expect(value(await voting.getBallot(code, guest, stranger)).you).toMatchObject({
        voterKind: "crowd",
        signedOutPlayer: false,
      });
      expect((await voting.submitBallot(code, guest, [ana, ben, cal], stranger)).ok).toBe(true);
    });
  });

  describe("getVotes", () => {
    test("while voting is open, a player who hasn't voted only gets the ballot count", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.submitBallot(code, ana, [ben, cal, ana]));
      expect(value(await voting.getVotes(code, ben))).toEqual({
        final: false,
        ballots: 1,
        tally: null,
      });
    });

    test("while voting is open, a player whose opponent conceded gets the live tallies", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.submitBallot(code, ana, [ben]));
      const votes = value(await voting.getVotes(code, ben));
      expect(votes.tally?.winners).toEqual([ben]);
    });

    test("while voting is open, a player who has voted gets the live tallies", async () => {
      const { code, ana, ben } = await voted(2, {}, { ana: 25, ben: 20 });
      value(await voting.submitBallot(code, ana, [ben]));
      expect(value(await voting.getVotes(code, ana))).toEqual({
        final: false,
        ballots: 1,
        tally: {
          ballots: 1,
          standings: [
            { playerId: ben, spent: 20, score: 1, places: [1] },
            { playerId: ana, spent: 25, score: 0, places: [0] },
          ],
          winners: [ben],
          tiebreak: "none",
        },
      });
    });

    test("while voting is open, a crowd voter who has voted gets the live tallies", async () => {
      const { code, ana, ben, outsider } = await voted(2, { votingAudience: "link" });
      value(await voting.submitBallot(code, outsider, [ana]));
      value(await voting.submitBallot(code, ben, [ana]));
      const votes = value(await voting.getVotes(code, outsider));
      expect(votes.tally).toMatchObject({ ballots: 2, winners: [ana] });
    });

    test("while voting is open, outsiders who haven't voted only get the ballot count", async () => {
      const { code, ana, ben } = await voted(2, { votingAudience: "link" });
      value(await voting.submitBallot(code, ben, [ana]));
      for (const viewer of [randomUUID(), null]) {
        expect(value(await voting.getVotes(code, viewer))).toEqual({
          final: false,
          ballots: 1,
          tally: null,
        });
      }
    });

    test("once voting closes, everyone gets the final tally, with every ballot in it", async () => {
      const { code, ana, ben, cal, outsider } = await voted(
        3,
        { votingAudience: "public" },
        { ana: 20, ben: 18, cal: 22 },
      );
      value(await voting.submitBallot(code, ana, [cal, ben, ana]));
      value(await voting.submitBallot(code, ben, [ana, cal, ben]));
      value(await voting.submitBallot(code, outsider, [ben, cal, ana]));
      value(await voting.closeVoting(code, ana));

      for (const viewer of [cal, outsider, null]) {
        const votes = value(await voting.getVotes(code, viewer));
        expect(votes.final).toBe(true);
        expect(votes.ballots).toBe(3);
        // A place is worth the same on every ballot: 1st 3, 2nd 2, 3rd 1.
        // Players: Cal 3 + 2, Ana 3, Ben 2. Crowd: Ben 3, Cal 2, Ana 1.
        expect(votes.tally).toMatchObject({
          ballots: 3,
          // How often each was 1st, 2nd and 3rd on the three ballots.
          standings: [
            { playerId: cal, score: 7, places: [1, 2, 0] },
            { playerId: ben, score: 5, places: [1, 1, 0] },
            { playerId: ana, score: 4, places: [1, 0, 1] },
          ],
          winners: [cal],
          tiebreak: "none",
        });
      }
    });

    test("when nobody votes, the lineup that spent less wins", async () => {
      const { code, ana, ben } = await voted(2, {}, { ana: 30, ben: 27 });
      now = DONE + 24 * HOUR;
      expect(value(await voting.getVotes(code, ana)).tally).toEqual({
        ballots: 0,
        standings: [
          { playerId: ben, spent: 27, score: 0, places: [0] },
          { playerId: ana, spent: 30, score: 0, places: [0] },
        ],
        winners: [ben],
        tiebreak: "spend",
      });
    });

    test("keeps the crowd's ballots once they're in, even if the owner then limits voting to players", async () => {
      const { code, ana, outsider } = await voted(2, { votingAudience: "link" });
      value(await voting.submitBallot(code, outsider, [ana]));
      value(await voting.updateVoting(code, ana, { audience: "players" }));
      value(await voting.closeVoting(code, ana));
      expect(value(await voting.getVotes(code, null)).tally?.winners).toEqual([ana]);
    });

    test("fails before the draft has finished", async () => {
      const { code } = value(await rooms.createRoom(randomUUID(), "Ana"));
      expect(await voting.getVotes(code, null)).toEqual(failure("voting_not_open"));
    });
  });

  describe("updateVoting", () => {
    test("the owner opens voting to outsiders", async () => {
      const { code, ana, outsider } = await voted(2);
      const view = value(await voting.updateVoting(code, ana, { audience: "link" }));
      expect(view).toMatchObject({ audience: "link", windowHours: 24, closed: false });
      expect((await voting.submitBallot(code, outsider, [ana])).ok).toBe(true);
      expect(value(await rooms.getRoom(code)).settings.votingAudience).toBe("link");
      expect(changed).toEqual([code]);
    });

    test("the window counts from the end of the draft", async () => {
      const { code, ana } = await voted(2);
      const view = value(await voting.updateVoting(code, ana, { windowHours: 72 }));
      expect(view.closesAt).toBe(new Date(DONE + 72 * HOUR).toISOString());
      expect(value(await rooms.getRoom(code)).settings.votingWindowHours).toBe(72);
    });

    test("refuses a window that has already run out, and leaves voting open", async () => {
      const { code, ana, ben } = await voted(2);
      now = DONE + 3 * HOUR;
      expect(await voting.updateVoting(code, ana, { windowHours: 2 })).toEqual(
        failure("window_passed"),
      );
      // Ending exactly now has passed too.
      expect(await voting.updateVoting(code, ana, { windowHours: 3 })).toEqual(
        failure("window_passed"),
      );
      expect(value(await voting.updateVoting(code, ana, { windowHours: 4 })).closed).toBe(false);
      expect((await voting.submitBallot(code, ben, [ana])).ok).toBe(true);
    });

    test("changing who can vote isn't refused for the window", async () => {
      const { code, ana } = await voted(2, { votingWindowHours: 1 });
      now = DONE + 30 * 60_000;
      const view = value(await voting.updateVoting(code, ana, { audience: "link" }));
      expect(view).toMatchObject({ audience: "link", closed: false });
    });

    test("only the owner can change it", async () => {
      const { code, ben } = await voted(2);
      expect(await voting.updateVoting(code, ben, { audience: "public" })).toEqual(
        failure("not_owner"),
      );
      expect(changed).toEqual([]);
    });

    test("can't reopen voting once it has closed", async () => {
      const { code, ana } = await voted(2);
      now = DONE + 24 * HOUR;
      expect(await voting.updateVoting(code, ana, { windowHours: 48 })).toEqual(
        failure("voting_closed"),
      );
    });
  });

  describe("when every player has voted", () => {
    const closesAt = async (code: string) =>
      value(await voting.getBallot(code, null)).voting.closesAt;

    test("a players-only vote ends 10 seconds later", async () => {
      const { code, ana, ben, cal } = await voted(3);
      value(await voting.submitBallot(code, ana, [ben, cal, ana]));
      value(await voting.abstain(code, cal));
      expect(await closesAt(code)).toBe(new Date(DONE + 24 * HOUR).toISOString());
      value(await voting.submitBallot(code, ben, [ana, cal, ben]));
      expect(await closesAt(code)).toBe(new Date(now + 10_000).toISOString());
    });

    test("head-to-head: one ballot concedes, so it ends the vote too", async () => {
      const { code, ana, ben } = await voted(2);
      value(await voting.submitBallot(code, ana, [ben]));
      expect(await closesAt(code)).toBe(new Date(now + 10_000).toISOString());
    });

    test("head-to-head: one abstention leaves the other player to vote", async () => {
      const { code, ana } = await voted(2);
      value(await voting.abstain(code, ana));
      expect(await closesAt(code)).toBe(new Date(DONE + 24 * HOUR).toISOString());
    });

    test("a vote open to outsiders keeps its window", async () => {
      const { code, ana, ben } = await voted(2, { votingAudience: "link" });
      value(await voting.submitBallot(code, ana, [ben]));
      expect(await closesAt(code)).toBe(new Date(DONE + 24 * HOUR).toISOString());
    });
  });

  describe("closeVoting", () => {
    test("the owner ends voting early, and the room is closed", async () => {
      const { code, ana } = await voted(2);
      expect(value(await voting.closeVoting(code, ana)).closed).toBe(true);
      expect(value(await rooms.getRoom(code)).status).toBe("closed");
      expect(changed).toEqual([code]);
    });

    test("only the owner can close it", async () => {
      const { code, ben } = await voted(2);
      expect(await voting.closeVoting(code, ben)).toEqual(failure("not_owner"));
    });

    test("closing twice fails", async () => {
      const { code, ana } = await voted(2);
      value(await voting.closeVoting(code, ana));
      expect(await voting.closeVoting(code, ana)).toEqual(failure("voting_closed"));
    });
  });

  test("once the window runs out, the room reads as closed and leaves the player's rooms", async () => {
    const { code, ana } = await voted(2);
    expect(value(await rooms.getRoom(code)).status).toBe("voting");
    expect(await rooms.listRoomsForPlayer(ana)).toEqual([
      expect.objectContaining({ code, status: "voting" }),
    ]);
    now = DONE + 24 * HOUR;
    expect(value(await rooms.getRoom(code)).status).toBe("closed");
    expect(await rooms.listRoomsForPlayer(ana)).toEqual([]);
  });

  test("a room the owner closed leaves the player's rooms", async () => {
    const { code, ana, ben } = await voted(2);
    value(await voting.closeVoting(code, ana));
    expect(await rooms.listRoomsForPlayer(ana)).toEqual([]);
    expect(await rooms.listRoomsForPlayer(ben)).toEqual([]);
  });

  describe("listFinishedRoomsForPlayer", () => {
    test("lists a room once its window runs out, with the players' pick winner", async () => {
      // Open to outsiders, so the window runs its course rather than ending once both players are done.
      const { code, ana, ben } = await voted(2, { votingAudience: "link" });
      value(await voting.submitBallot(code, ana, [ben]));
      expect(await voting.listFinishedRoomsForPlayer(ana)).toEqual([]);
      now = DONE + 24 * HOUR;
      const finished = {
        code,
        players: 2,
        votingEndedAt: new Date(DONE + 24 * HOUR).toISOString(),
        winners: ["Ben"],
      };
      expect(await voting.listFinishedRoomsForPlayer(ana)).toEqual([
        { ...finished, youWon: false },
      ]);
      expect(await voting.listFinishedRoomsForPlayer(ben)).toEqual([{ ...finished, youWon: true }]);
    });

    test("lists a room the owner closed, from when they closed it", async () => {
      const { code, ana } = await voted(2);
      value(await voting.closeVoting(code, ana));
      expect(await voting.listFinishedRoomsForPlayer(ana)).toEqual([
        expect.objectContaining({ code, votingEndedAt: new Date(DONE + HOUR).toISOString() }),
      ]);
    });

    test("names every winner when they share the win", async () => {
      // Nobody voted, so Ana and Ben tie on points and on what they spent.
      const { code, ana, ben, cal } = await voted(3, {}, { ana: 10, ben: 10, cal: 25 });
      value(await voting.closeVoting(code, ana));
      const [room] = await voting.listFinishedRoomsForPlayer(cal);
      expect([...room!.winners].sort()).toEqual(["Ana", "Ben"]);
      expect(room!.youWon).toBe(false);
      expect((await voting.listFinishedRoomsForPlayer(ben))[0]!.youWon).toBe(true);
    });

    test("leaves out rooms that ended over a week ago, and other players' rooms", async () => {
      const { code, ana, outsider } = await voted(2);
      value(await voting.closeVoting(code, ana));
      expect(await voting.listFinishedRoomsForPlayer(outsider)).toEqual([]);
      now = DONE + HOUR + 7 * 24 * HOUR;
      expect(await voting.listFinishedRoomsForPlayer(ana)).toEqual([]);
    });

    test(`lists the ${FINISHED_ROOMS_LIMIT} that ended most recently`, async () => {
      const ana = randomUUID();
      const codes: string[] = [];
      for (let i = 0; i <= FINISHED_ROOMS_LIMIT; i++) {
        const { code } = value(await rooms.createRoom(ana, "Ana"));
        value(await rooms.joinRoom(code, randomUUID(), "Ben"));
        await finishDraft(db.pool, rooms, { code, ownerId: ana, spent: {}, completedAt: DONE });
        now = DONE + (i + 1) * HOUR;
        value(await voting.closeVoting(code, ana));
        codes.push(code);
      }
      const listed = await voting.listFinishedRoomsForPlayer(ana);
      expect(listed.map((room) => room.code)).toEqual(
        codes.reverse().slice(0, FINISHED_ROOMS_LIMIT),
      );
    });
  });
});

type Ids = Record<"ana" | "ben" | "cal" | "outsider", string>;
type Ids5 = Record<"ana" | "ben" | "cal" | "dee" | "eve", string>;
