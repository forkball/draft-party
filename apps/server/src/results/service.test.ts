import { randomUUID } from "node:crypto";
import type { RoomSettingsPatch } from "@draft/api";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { RoomEvents } from "../shared/room-events.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import type { RoomService } from "../rooms/service.ts";
import { finishDraft, votingServices } from "../test/voting.ts";
import type { VotingService } from "../voting/service.ts";
import { createResultsService, type ResultsService } from "./service.ts";
import { value } from "../test/result.ts";

const HOUR = 3_600_000;
const DONE = Date.parse("2026-11-18T12:00:00Z");

describeWithDatabase("results service", () => {
  const db = useTestDatabase();
  let now: number;
  let rooms: RoomService;
  let voting: VotingService;
  let results: ResultsService;
  let votesChanged: string[];

  beforeAll(() => {
    const clock = () => now;
    ({ rooms, voting } = votingServices(db.pool, clock));
    const events = new RoomEvents();
    events.on("votesChanged", (code) => votesChanged.push(code));
    results = createResultsService({ db: db.pool, events, clock });
  });
  beforeEach(() => {
    now = DONE + HOUR;
    votesChanged = [];
  });

  /** Gives `playerId` the artist `artist-N` at `price`, in the next lot. */
  async function pick(code: string, playerId: string, artist: number, price: number) {
    await db.pool.query(
      `insert into lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
       select r.id, $2, a.artist_id, a.tier, $4,
         (select count(*) + 1 from lineup_picks p where p.room_id = r.id)
       from rooms r join room_artists a on a.room_id = r.id
       where r.code = $1 and a.artist_id = $3`,
      [code, playerId, `artist-${artist}`, price],
    );
  }

  /**
   * A finished 2-player draft. Ana won three artists, Ben one. Budgets are $30. Naming runs
   * for `namingMs` after the draft: none unless a test is about naming.
   */
  async function finished(settings: RoomSettingsPatch = {}, namingMs = 0) {
    const ana = randomUUID();
    const ben = randomUUID();
    const { code } = value(await rooms.createRoom(ana, "Ana", settings));
    value(await rooms.joinRoom(code, ben, "Ben"));
    await finishDraft(db.pool, rooms, {
      code,
      ownerId: ana,
      spent: {},
      completedAt: DONE,
      namingMs,
    });
    // The test catalog has 8 artists per tier: artist-1 to 8 are tier 1, 9 to 16 tier 2.
    await pick(code, ana, 10, 4); // tier 2, $4
    await pick(code, ana, 1, 6); // tier 1, $6
    await pick(code, ana, 9, 7); // tier 2, $7
    await pick(code, ben, 2, 12); // tier 1, $12
    return { code, ana, ben };
  }

  test("returns every lineup, billed by tier then price, with spent and remaining", async () => {
    const { code, ana, ben } = await finished({ votingAudience: "link" });
    value(await voting.closeVoting(code, ana));
    const response = value(await results.getResults(code, ana));
    expect(response.code).toBe(code);
    expect(response.status).toBe("closed");
    expect(response.anonymous).toBe(false);
    expect(response.votingAudience).toBe("link");
    expect(response.genres).toEqual([]);
    expect(response.decades).toEqual([]);
    expect(response.budget).toBe(30);
    const byId = Object.fromEntries(response.players.map((p) => [p.playerId, p]));
    expect(byId[ana]).toEqual({
      playerId: ana,
      displayName: "Ana",
      color: "blue",
      lineupName: null,
      spent: 17,
      remaining: 13,
      lineup: [
        { artistId: "artist-1", name: "Artist 1", tier: 1, price: 6 },
        { artistId: "artist-9", name: "Artist 9", tier: 2, price: 7 },
        { artistId: "artist-10", name: "Artist 10", tier: 2, price: 4 },
      ],
    });
    expect(byId[ben]).toMatchObject({
      spent: 12,
      remaining: 18,
      lineup: [{ artistId: "artist-2" }],
    });
  });

  test("lists players in draft order once voting closes", async () => {
    const { code, ana } = await finished({ votingAudience: "public" });
    value(await voting.closeVoting(code, ana));
    const { rows } = await db.pool.query<{ player_id: string }>(
      `select player_id from room_players p join rooms r on r.id = p.room_id
       where r.code = $1 order by draft_position`,
      [code],
    );
    const response = value(await results.getResults(code, ana));
    expect(response.players.map((p) => p.playerId)).toEqual(rows.map((r) => r.player_id));
  });

  test("while voting is open, hides the players' names and colors from everyone, players included, until it closes", async () => {
    const { code, ana } = await finished({ votingAudience: "link" });
    for (const viewer of [ana, randomUUID(), null]) {
      const response = value(await results.getResults(code, viewer));
      expect(response.anonymous).toBe(true);
      expect(response.players.map((p) => p.displayName)).toEqual(["Lineup A", "Lineup B"]);
      expect(response.players.map((p) => p.color)).toEqual([null, null]);
      expect(response.players.map((p) => p.lineup.length).sort()).toEqual([1, 3]);
    }

    value(await voting.closeVoting(code, ana));
    const closed = value(await results.getResults(code, null));
    expect(closed.anonymous).toBe(false);
    expect(closed.players.map((p) => p.displayName).sort()).toEqual(["Ana", "Ben"]);
    expect(closed.players.map((p) => p.color).sort()).toEqual(["blue", "orange"]);
  });

  describe("in a players-only room", () => {
    test("players see the lineups", async () => {
      const { code, ben } = await finished();
      expect(value(await results.getResults(code, ben)).players).toHaveLength(2);
    });

    test("anyone else, with or without a token, gets not_a_player", async () => {
      const { code } = await finished();
      for (const viewer of [randomUUID(), null]) {
        expect(await results.getResults(code, viewer)).toEqual({
          ok: false,
          error: "not_a_player",
        });
      }
    });
  });

  test("says closed once voting has ended", async () => {
    const { code, ana } = await finished();
    value(await voting.closeVoting(code, ana));
    expect(value(await results.getResults(code, ana)).status).toBe("closed");
  });

  test("fails before the draft has finished, and for an unknown room", async () => {
    const { code } = value(
      await rooms.createRoom(randomUUID(), "Ana", { votingAudience: "public" }),
    );
    expect(await results.getResults(code, null)).toEqual({
      ok: false,
      error: "draft_not_finished",
    });
    expect(await results.getResults("ZZZZZZ", null)).toEqual({
      ok: false,
      error: "room_not_found",
    });
  });

  describe("naming a lineup", () => {
    const NAMING_MS = 60_000;
    /** A finished draft whose players are naming their lineups: the draft ended just now. */
    async function naming(settings: RoomSettingsPatch = {}) {
      now = DONE + 1_000;
      return finished(settings, NAMING_MS);
    }
    const opensAt = async (code: string) =>
      new Date(value(await voting.getBallot(code, null)).voting.opensAt).getTime();

    test("a player names their lineup, and while voting is open, everyone knows it by that name", async () => {
      const { code, ana, ben } = await naming({ votingAudience: "link" });
      expect(value(await results.nameLineup(code, ana, "Anapalooza"))).toEqual({
        lineupName: "Anapalooza",
      });
      expect(votesChanged).toEqual([code]);

      // The players too: the vote goes by the festivals, not by who drafted them.
      for (const viewer of [ana, ben, null]) {
        const shown = value(await results.getResults(code, viewer));
        expect(shown.anonymous).toBe(true);
        expect(Object.fromEntries(shown.players.map((p) => [p.playerId, p.displayName]))).toEqual({
          [ana]: "Anapalooza",
          [ben]: "Lineup A",
        });
      }
      expect(value(await voting.getBallot(code, ben)).lineups).toEqual(
        expect.arrayContaining([
          { playerId: ana, displayName: "Anapalooza", color: null, lineupName: null },
        ]),
      );

      // Once voting closes, the name goes over its player's.
      value(await results.nameLineup(code, ben, null));
      value(await voting.closeVoting(code, ana));
      const closed = value(await results.getResults(code, null));
      expect(closed.players.find((p) => p.playerId === ana)).toMatchObject({
        displayName: "Ana",
        lineupName: "Anapalooza",
      });
    });

    test("renames it while naming is open, and clears it with null", async () => {
      const { code, ana } = await naming();
      value(await results.nameLineup(code, ana, "Anapalooza"));
      value(await results.nameLineup(code, ana, "Ana Fest"));
      const anaOf = async () =>
        value(await results.getResults(code, ana)).players.find((p) => p.playerId === ana);
      expect(await anaOf()).toMatchObject({ displayName: "Ana Fest" });
      expect(value(await results.nameLineup(code, ana, null))).toEqual({ lineupName: null });
      expect(await anaOf()).toMatchObject({ displayName: expect.stringMatching(/^Lineup [AB]$/) });
    });

    test("voting opens once every player has named theirs or skipped, and the window counts from then", async () => {
      const { code, ana, ben } = await naming();
      expect(await opensAt(code)).toBe(DONE + NAMING_MS);
      expect(value(await voting.getBallot(code, ana)).voting.naming).toBe(true);
      expect(value(await results.getResults(code, ana)).naming).toBe(true);
      expect(await voting.abstain(code, ana)).toEqual({ ok: false, error: "naming_open" });

      value(await results.nameLineup(code, ana, "Anapalooza"));
      // Saving again doesn't count twice.
      value(await results.nameLineup(code, ana, "Ana Fest"));
      expect(await opensAt(code)).toBe(DONE + NAMING_MS);

      now += 5_000;
      value(await results.nameLineup(code, ben, null));
      const ballot = value(await voting.getBallot(code, ana));
      expect(ballot.voting).toMatchObject({
        naming: false,
        opensAt: new Date(now).toISOString(),
        closesAt: new Date(now + 24 * HOUR).toISOString(),
      });
      expect(value(await voting.abstain(code, ana))).toBeUndefined();
      expect(value(await results.getResults(code, ana)).naming).toBe(false);
    });

    test("without everyone, voting opens when the time runs out, and the names are fixed", async () => {
      const { code, ana } = await naming();
      value(await results.nameLineup(code, ana, "Anapalooza"));
      now = DONE + NAMING_MS;
      expect(value(await voting.getBallot(code, ana)).voting).toMatchObject({
        naming: false,
        closesAt: new Date(DONE + NAMING_MS + 24 * HOUR).toISOString(),
      });
      expect(await results.nameLineup(code, ana, "Too late")).toEqual({
        ok: false,
        error: "naming_closed",
      });
      expect(votesChanged).toEqual([code]);
    });

    test("only a player in the room can name a lineup", async () => {
      const { code } = await naming({ votingAudience: "public" });
      expect(await results.nameLineup(code, randomUUID(), "Gatecrash")).toEqual({
        ok: false,
        error: "not_a_player",
      });
      expect(votesChanged).toEqual([]);
    });

    test("not before the draft ends, nor once voting has closed", async () => {
      const cal = randomUUID();
      const { code: lobby } = value(await rooms.createRoom(cal, "Cal"));
      expect(await results.nameLineup(lobby, cal, "Too soon")).toEqual({
        ok: false,
        error: "draft_not_finished",
      });

      const { code, ana } = await naming();
      value(await voting.closeVoting(code, ana));
      expect(await results.nameLineup(code, ana, "Too late")).toEqual({
        ok: false,
        error: "naming_closed",
      });
      expect(await results.nameLineup("ZZZZZZ", ana, "Nowhere")).toEqual({
        ok: false,
        error: "room_not_found",
      });
    });
  });
});
