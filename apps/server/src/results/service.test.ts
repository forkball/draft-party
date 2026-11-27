import { randomUUID } from "node:crypto";
import type { RoomSettingsPatch } from "@draft/api";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { RoomEvents } from "../rooms/events.ts";
import { createRoomService, type RoomService } from "../rooms/service.ts";
import type { Result } from "../shared/result.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { finishDraft } from "../test/voting.ts";
import { createVotingService } from "../voting/service.ts";
import { createResultsService, type ResultsService } from "./service.ts";

function value<T, E extends string>(result: Result<T, E>): T {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.value;
}

const HOUR = 3_600_000;
const DONE = Date.parse("2026-11-18T12:00:00Z");

describeWithDatabase("results service", () => {
  const db = useTestDatabase();
  let now: number;
  let rooms: RoomService;
  let results: ResultsService;

  beforeAll(() => {
    const clock = () => now;
    rooms = createRoomService({
      db: db.pool,
      events: new RoomEvents(),
      catalog: testCatalog(),
      clock,
    });
    results = createResultsService({ db: db.pool, clock });
  });
  beforeEach(() => {
    now = DONE + HOUR;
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

  /** A finished 2-player draft. Ana won three artists, Ben one. Budgets are $30. */
  async function finished(settings: RoomSettingsPatch = {}) {
    const ana = randomUUID();
    const ben = randomUUID();
    const { code } = value(await rooms.createRoom(ana, "Ana", settings));
    value(await rooms.joinRoom(code, ben, "Ben"));
    await finishDraft(db.pool, rooms, { code, ownerId: ana, spent: {}, completedAt: DONE });
    // The test catalog has 8 artists per tier: artist-1 to 8 are tier 1, 9 to 16 tier 2.
    await pick(code, ana, 10, 4); // tier 2, $4
    await pick(code, ana, 1, 6); // tier 1, $6
    await pick(code, ana, 9, 7); // tier 2, $7
    await pick(code, ben, 2, 12); // tier 1, $12
    return { code, ana, ben };
  }

  test("returns every lineup, billed by tier then price, with spent and remaining", async () => {
    const { code, ana, ben } = await finished({ votingAudience: "link" });
    const response = value(await results.getResults(code, null));
    expect(response.code).toBe(code);
    expect(response.status).toBe("voting");
    expect(response.votingAudience).toBe("link");
    expect(response.genres).toEqual([]);
    expect(response.budget).toBe(30);
    const byId = Object.fromEntries(response.players.map((p) => [p.playerId, p]));
    expect(byId[ana]).toEqual({
      playerId: ana,
      displayName: "Ana",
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

  test("lists players in draft order", async () => {
    const { code } = await finished({ votingAudience: "public" });
    const { rows } = await db.pool.query<{ player_id: string }>(
      `select player_id from room_players p join rooms r on r.id = p.room_id
       where r.code = $1 order by draft_position`,
      [code],
    );
    const response = value(await results.getResults(code, null));
    expect(response.players.map((p) => p.playerId)).toEqual(rows.map((r) => r.player_id));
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
    const voting = createVotingService({ db: db.pool, events: new RoomEvents(), clock: () => now });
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
});
