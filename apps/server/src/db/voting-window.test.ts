import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import { listDraftedRoomsForPlayer } from "../db/queries/history.queries.ts";
import { findRoomByCode, listRoomsForPlayer } from "../db/queries/rooms.queries.ts";
import {
  closeVoting,
  listFinishedRoomsForPlayer,
  updateVoting,
} from "../db/queries/votes.queries.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { isVotingClosed, roomStatus } from "./voting-window.ts";

const NOW = Date.parse("2026-06-01T12:00:00Z");
const at = (offsetMs: number) => new Date(NOW + offsetMs);
const HOUR = 3_600_000;

describe("isVotingClosed", () => {
  test("is open with no vote yet", () => {
    expect(isVotingClosed({ status: "lobby", voting_ended_at: null }, NOW)).toBe(false);
  });

  test("closes the moment the vote ends", () => {
    expect(isVotingClosed({ status: "voting", voting_ended_at: at(1) }, NOW)).toBe(false);
    expect(isVotingClosed({ status: "voting", voting_ended_at: at(0) }, NOW)).toBe(true);
  });

  test("shows a vote whose window ran out as closed", () => {
    expect(roomStatus({ status: "voting", voting_ended_at: at(-1) }, NOW)).toBe("closed");
    expect(roomStatus({ status: "voting", voting_ended_at: at(1) }, NOW)).toBe("voting");
    expect(roomStatus({ status: "drafting", voting_ended_at: null }, NOW)).toBe("drafting");
  });
});

/**
 * Every query that decides whether a vote has ended has to agree with the
 * others, or a player could be told voting is open in one place and closed in
 * another. Each case is a room, and every query is checked against it.
 */
describeWithDatabase("the voting window across queries", () => {
  const db = useTestDatabase();

  interface Room {
    status: "lobby" | "drafting" | "voting" | "closed";
    closesAt: Date | null;
    closedAt: Date | null;
  }

  const cases: { name: string; room: Room; closed: boolean }[] = [
    {
      name: "in the lobby",
      room: { status: "lobby", closesAt: null, closedAt: null },
      closed: false,
    },
    {
      name: "drafting",
      room: { status: "drafting", closesAt: null, closedAt: null },
      closed: false,
    },
    {
      name: "voting, window still open",
      room: { status: "voting", closesAt: at(HOUR), closedAt: null },
      closed: false,
    },
    {
      name: "voting, window ends now",
      room: { status: "voting", closesAt: at(0), closedAt: null },
      closed: true,
    },
    {
      name: "voting, window ran out",
      room: { status: "voting", closesAt: at(-HOUR), closedAt: null },
      closed: true,
    },
    {
      name: "closed early by the owner",
      room: { status: "closed", closesAt: at(HOUR), closedAt: at(-60_000) },
      closed: true,
    },
    {
      name: "closed by the owner just now",
      room: { status: "closed", closesAt: at(HOUR), closedAt: at(0) },
      closed: true,
    },
  ];

  async function insert(room: Room) {
    const player = randomUUID();
    // Codes are 6 characters from a set without look-alikes.
    const code = Array.from(
      { length: 6 },
      () => "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[Math.floor(Math.random() * 31)],
    ).join("");
    const draftCompletedAt = room.closesAt ? at(-24 * HOUR) : null;
    const { rows } = await db.pool.query<{ id: string }>(
      `insert into rooms (code, owner_player_id, settings, status,
         draft_completed_at, voting_opens_at, voting_closes_at, voting_closed_at, ballot_format)
       values ($1, $2, '{}', $3, $4, $4, $5, $6,
         case when $3 in ('voting', 'closed') then 'ranked' end) returning id`,
      [code, player, room.status, draftCompletedAt, room.closesAt, room.closedAt],
    );
    const id = rows[0]!.id;
    await db.pool.query(
      "insert into room_players (room_id, player_id, display_name, color) values ($1, $2, 'Ana', 'blue')",
      [id, player],
    );
    return { id, code, player };
  }

  test.each(cases)("$name", async ({ room, closed }) => {
    const { code, player } = await insert(room);
    const now = new Date(NOW);

    const [found] = await findRoomByCode.run({ code }, db.pool);
    expect(isVotingClosed(found!, NOW)).toBe(closed);

    const active = await listRoomsForPlayer.run({ player_id: player, now, limit: 10 }, db.pool);
    expect(active.some((row) => row.code === code)).toBe(!closed);

    const finished = await listFinishedRoomsForPlayer.run(
      { player_id: player, now, since: at(-7 * 24 * HOUR), limit: 10 },
      db.pool,
    );
    expect(finished.some((row) => row.code === code)).toBe(closed);

    const drafted = await listDraftedRoomsForPlayer.run({ player_id: player }, db.pool);
    const history = drafted.find((row) => row.code === code);
    if (history) expect(roomStatus(history, NOW)).toBe(roomStatus(found!, NOW));
  });

  test("changing the window or closing returns the same end as reading the room", async () => {
    const { id, code } = await insert({ status: "voting", closesAt: at(HOUR), closedAt: null });

    const [moved] = await updateVoting.run(
      { id, settings: {}, voting_closes_at: at(-HOUR) },
      db.pool,
    );
    let [found] = await findRoomByCode.run({ code }, db.pool);
    expect(moved!.voting_ended_at).toEqual(found!.voting_ended_at);
    expect(isVotingClosed(found!, NOW)).toBe(true);

    await updateVoting.run({ id, settings: {}, voting_closes_at: at(HOUR) }, db.pool);
    const [closedNow] = await closeVoting.run({ id, voting_closed_at: at(0) }, db.pool);
    [found] = await findRoomByCode.run({ code }, db.pool);
    expect(closedNow!.voting_ended_at).toEqual(found!.voting_ended_at);
    expect(isVotingClosed(found!, NOW)).toBe(true);
  });

  test("a room can't be closed without the time voting closed", async () => {
    await expect(insert({ status: "closed", closesAt: at(HOUR), closedAt: null })).rejects.toThrow(
      /rooms_closed_has_voting_closed_at/,
    );
  });
});
