import { randomUUID } from "node:crypto";
import { PLAYER_COLORS, RoomStatusSchema } from "@draft/api";
import { afterEach, beforeEach, expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";

describeWithDatabase("schema", () => {
  const db = useTestDatabase();

  // One room with two players, two artists, an event, a pick and a ballot, made for each test
  // and deleted after it, so a test that deletes or changes it doesn't affect the others.
  const roomId = randomUUID();
  const ana = randomUUID();
  const ben = randomUUID();

  const sql = (text: string, values: unknown[] = []) => db.pool.query(text, values);

  afterEach(() => sql("delete from rooms where id = $1", [roomId]));
  beforeEach(async () => {
    await sql("insert into rooms (id, code, owner_player_id) values ($1, 'K7MPQ2', $2)", [
      roomId,
      ana,
    ]);
    await sql(
      `insert into room_players (room_id, player_id, display_name, color)
       values ($1, $2, 'Ana', 'blue'), ($1, $3, 'Ben', 'orange')`,
      [roomId, ana, ben],
    );
    await sql(
      `insert into room_artists (room_id, artist_id, name, popularity, tier)
       values ($1, 'radiohead', 'Radiohead', 92, 1), ($1, 'bjork', 'Björk', 80.5, 1)`,
      [roomId],
    );
    await sql("insert into room_events (room_id, version, type) values ($1, 1, 'lotStarted')", [
      roomId,
    ]);
    await sql(
      `insert into lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
       values ($1, $2, 'radiohead', 1, 22, 1)`,
      [roomId, ana],
    );
    await sql(
      `insert into ballots (room_id, voter_player_id, voter_kind, ranking)
       values ($1, $2, 'player', $3)`,
      [roomId, ana, JSON.stringify([ben])],
    );
  });

  test.each([
    {
      name: "a duplicate room code",
      text: "insert into rooms (code, owner_player_id) values ('K7MPQ2', $1)",
      values: () => [randomUUID()],
      error: /rooms_code_key/,
    },
    ...["K7MPQ", "K7MPQ22", "k7mpq2", "K7MPQ0", "OOOOOO", "IIIIII", "LLLLLL", "111111"].map(
      (code) => ({
        name: `an invalid room code ${JSON.stringify(code)}`,
        text: "insert into rooms (code, owner_player_id) values ($2, $1)",
        values: () => [randomUUID(), code],
        error: /rooms_code_check/,
      }),
    ),
    {
      name: "an unknown room status",
      text: "insert into rooms (code, owner_player_id, status) values ('BX4TRN', $1, 'paused')",
      values: () => [randomUUID()],
      error: /rooms_status_check/,
    },
    {
      name: "a display name that differs only in case",
      text: "insert into room_players (room_id, player_id, display_name, color) values ($1, $2, 'aNA', 'red')",
      values: () => [roomId, randomUUID()],
      error: /room_players_display_name_key/,
    },
    {
      name: "the same player joining twice",
      text: "insert into room_players (room_id, player_id, display_name, color) values ($1, $2, 'Ana 2', 'red')",
      values: () => [roomId, ana],
      error: /room_players_pkey/,
    },
    {
      name: "a color someone in the room has",
      text: "insert into room_players (room_id, player_id, display_name, color) values ($1, $2, 'Cal', 'orange')",
      values: () => [roomId, randomUUID()],
      error: /room_players_color_key/,
    },
    {
      name: "a color that isn't in the palette",
      text: "insert into room_players (room_id, player_id, display_name, color) values ($1, $2, 'Cal', 'beige')",
      values: () => [roomId, randomUUID()],
      error: /room_players_color_check/,
    },
    {
      name: "a seat without a color",
      text: "insert into room_players (room_id, player_id, display_name) values ($1, $2, 'Cal')",
      values: () => [roomId, randomUUID()],
      error: /null value in column "color"/,
    },
    {
      name: "a duplicate (room_id, version) event",
      text: "insert into room_events (room_id, version, type) values ($1, 1, 'bidAccepted')",
      values: () => [roomId],
      error: /room_events_room_id_version_key/,
    },
    {
      name: "the same artist picked twice in a room",
      text: `insert into lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
             values ($1, $2, 'radiohead', 1, 5, 2)`,
      values: () => [roomId, ben],
      error: /lineup_picks_room_id_artist_id_key/,
    },
    {
      name: "two picks for the same lot",
      text: `insert into lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
             values ($1, $2, 'bjork', 1, 5, 1)`,
      values: () => [roomId, ben],
      error: /lineup_picks_room_id_lot_number_key/,
    },
    {
      name: "a pick by someone who isn't a player",
      text: `insert into lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
             values ($1, $2, 'bjork', 1, 5, 2)`,
      values: () => [roomId, randomUUID()],
      error: /lineup_picks_room_id_player_id_fkey/,
    },
    {
      name: "a player in a room that doesn't exist",
      text: "insert into room_players (room_id, player_id, display_name, color) values ($1, $2, 'Cal', 'red')",
      values: () => [randomUUID(), randomUUID()],
      error: /room_players_room_id_fkey/,
    },
    {
      name: "a second ballot from the same voter",
      text: `insert into ballots (room_id, voter_player_id, voter_kind, ranking)
             values ($1, $2, 'player', '[]')`,
      values: () => [roomId, ana],
      error: /ballots_pkey/,
    },
    {
      name: "an unknown voter kind",
      text: `insert into ballots (room_id, voter_player_id, voter_kind, ranking)
             values ($1, $2, 'judge', '[]')`,
      values: () => [roomId, randomUUID()],
      error: /ballots_voter_kind_check/,
    },
    {
      name: "a ranking that isn't a list",
      text: `insert into ballots (room_id, voter_player_id, voter_kind, ranking)
             values ($1, $2, 'crowd', '{}')`,
      values: () => [roomId, randomUUID()],
      error: /ballots_ranking_check/,
    },
  ])("rejects $name", async ({ text, values, error }) => {
    await expect(sql(text, values())).rejects.toThrow(error);
  });

  test("int8 and numeric columns come back as numbers", async () => {
    const { rows } = await sql(
      `select e.id, a.popularity
       from room_events e join room_artists a using (room_id)
       where a.artist_id = 'bjork'`,
    );
    expect(rows).toEqual([{ id: expect.any(Number), popularity: 80.5 }]);
  });

  test("deleting a room deletes all of its rows", async () => {
    await sql("insert into room_state (room_id, version, state) values ($1, 1, '{}')", [roomId]);
    const count = async () => {
      const { rows } = await sql(
        `select
           (select count(*) from room_players where room_id = $1) +
           (select count(*) from room_artists where room_id = $1) +
           (select count(*) from room_state where room_id = $1) +
           (select count(*) from room_events where room_id = $1) +
           (select count(*) from lineup_picks where room_id = $1) +
           (select count(*) from ballots where room_id = $1) as rows`,
        [roomId],
      );
      return rows[0].rows as number;
    };
    expect(await count()).toBe(8);

    await sql("delete from rooms where id = $1", [roomId]);
    expect(await count()).toBe(0);
  });

  // The service casts `rooms.status` to `RoomStatus`, so the two lists must match.
  test("rooms.status allows exactly the statuses in @draft/api", async () => {
    const { rows } = await sql(
      "select pg_get_constraintdef(oid) as definition from pg_constraint where conname = 'rooms_status_check'",
    );
    const definition = String(rows[0]?.definition);
    const allowed = [...definition.matchAll(/'(\w+)'/g)].map((match) => match[1]);
    expect(allowed.sort()).toEqual([...RoomStatusSchema.options].sort());
  });

  // The services cast both columns to `PlayerColor`, so they must allow exactly the palette.
  test.each(["room_players_color_check", "accounts_color_check"])(
    "%s allows exactly PLAYER_COLORS",
    async (constraint) => {
      const { rows } = await sql(
        "select pg_get_constraintdef(oid) as definition from pg_constraint where conname = $1",
        [constraint],
      );
      const definition = String(rows[0]?.definition);
      const allowed = [...definition.matchAll(/'(\w+)'/g)].map((match) => match[1]);
      expect(allowed.sort()).toEqual([...PLAYER_COLORS].sort());
    },
  );
});
