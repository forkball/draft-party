import { randomUUID } from "node:crypto";
import type { Genre, RoomSettingsPatch } from "@draft/api";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { RoomEvents } from "../rooms/events.ts";
import { createRoomService, type RoomService } from "../rooms/service.ts";
import type { Result } from "../shared/result.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { finishDraft } from "../test/voting.ts";
import { createVotingService, type VotingService } from "../voting/service.ts";
import { createHistoryService, type HistoryService } from "./service.ts";

function value<T, E extends string>(result: Result<T, E>): T {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.value;
}

const HOUR = 3_600_000;
/** When the first draft in these tests finishes. */
const DONE = Date.parse("2026-11-18T12:00:00Z");

describeWithDatabase("history service", () => {
  const db = useTestDatabase();
  let now: number;
  let rooms: RoomService;
  let voting: VotingService;
  let history: HistoryService;

  beforeAll(() => {
    const events = new RoomEvents();
    const clock = () => now;
    // Every artist is in both genres, so a room drafting from them has enough to start.
    const genres: Genre[] = ["rock", "folk"];
    const artists = testCatalog().artists.map((artist) => ({ ...artist, genres }));
    const catalog = { getArtists: async () => artists };
    rooms = createRoomService({ db: db.pool, events, catalog, clock });
    voting = createVotingService({ db: db.pool, events, clock });
    history = createHistoryService({ db: db.pool, clock });
  });
  beforeEach(() => {
    now = DONE + HOUR;
  });

  /** A finished room with Ana (the owner) and the others named, each spending what's given. */
  async function drafted(
    players: Record<string, { id: string; spent: number }>,
    {
      settings = {},
      completedAt = DONE,
    }: { settings?: RoomSettingsPatch; completedAt?: number } = {},
  ) {
    const [[ownerName, owner], ...others] = Object.entries(players) as [
      [string, { id: string; spent: number }],
      ...[string, { id: string; spent: number }][],
    ];
    const { code } = value(await rooms.createRoom(owner.id, ownerName, settings));
    for (const [name, { id }] of others) value(await rooms.joinRoom(code, id, name));
    await finishDraft(db.pool, rooms, {
      code,
      ownerId: owner.id,
      spent: Object.fromEntries(Object.values(players).map(({ id, spent }) => [id, spent])),
      completedAt,
    });
    return code;
  }

  test("is empty for a player who hasn't finished a draft", async () => {
    const ana = randomUUID();
    await rooms.createRoom(ana, "Ana");
    expect(await history.getHistory(ana)).toEqual({
      totals: { drafts: 0, wins: 0 },
      rooms: [],
    });
  });

  test("lists a draft with its players, your name and its visibility, without results while voting is open", async () => {
    const ana = randomUUID();
    const ben = randomUUID();
    const code = await drafted({ Ana: { id: ana, spent: 12 }, Ben: { id: ben, spent: 20 } });

    const { totals, rooms: listed } = await history.getHistory(ben);
    expect(totals).toEqual({ drafts: 1, wins: 0 });
    expect(listed).toEqual([
      {
        code,
        visibility: "private",
        genres: [],
        decades: [],
        draftedAt: new Date(DONE).toISOString(),
        status: "voting",
        players: expect.arrayContaining(["Ana", "Ben"]),
        displayName: "Ben",
        result: null,
      },
    ]);
  });

  test("says when a room was public", async () => {
    const ana = randomUUID();
    await drafted(
      { Ana: { id: ana, spent: 5 }, Ben: { id: randomUUID(), spent: 5 } },
      { settings: { visibility: "public" } },
    );
    expect((await history.getHistory(ana)).rooms[0]!.visibility).toBe("public");
  });

  test("says which genres a room drafted from", async () => {
    const ana = randomUUID();
    await drafted(
      { Ana: { id: ana, spent: 5 }, Ben: { id: randomUUID(), spent: 5 } },
      { settings: { genres: ["rock", "folk"] } },
    );
    expect((await history.getHistory(ana)).rooms[0]!.genres).toEqual(["rock", "folk"]);
  });

  test("once voting closes, says where your lineup placed and counts 1st as a win", async () => {
    const ana = randomUUID();
    const ben = randomUUID();
    const code = await drafted(
      { Ana: { id: ana, spent: 20 }, Ben: { id: ben, spent: 20 } },
      { settings: { votingAudience: "link" } },
    );
    value(await voting.submitBallot(code, ana, [ben]));
    value(await voting.closeVoting(code, ana));

    const forBen = await history.getHistory(ben);
    expect(forBen.rooms[0]).toMatchObject({
      status: "closed",
      result: { place: 1, tied: false },
    });
    expect(forBen.totals).toEqual({ drafts: 1, wins: 1 });
    const forAna = await history.getHistory(ana);
    expect(forAna.rooms[0]!.result).toEqual({ place: 2, tied: false });
    expect(forAna.totals).toEqual({ drafts: 1, wins: 0 });
  });

  test("counts the crowd's ballots with the players'", async () => {
    const ana = randomUUID();
    const ben = randomUUID();
    const code = await drafted(
      { Ana: { id: ana, spent: 20 }, Ben: { id: ben, spent: 20 } },
      { settings: { votingAudience: "link" } },
    );
    value(await voting.submitBallot(code, ana, [ben]));
    value(await voting.submitBallot(code, randomUUID(), [ana]));
    value(await voting.submitBallot(code, randomUUID(), [ana]));
    value(await voting.closeVoting(code, ana));

    // Ben has Ana's vote, but Ana has two from the crowd.
    const { totals, rooms: listed } = await history.getHistory(ana);
    expect(listed[0]!.result).toEqual({ place: 1, tied: false });
    expect(totals).toEqual({ drafts: 1, wins: 1 });
  });

  test("counts a vote whose window ran out as closed", async () => {
    const ana = randomUUID();
    const ben = randomUUID();
    await drafted({ Ana: { id: ana, spent: 10 }, Ben: { id: ben, spent: 25 } });
    now = DONE + 24 * HOUR;

    const [room] = (await history.getHistory(ana)).rooms;
    // No ballots: the cheaper lineup wins on spend.
    expect(room).toMatchObject({
      status: "closed",
      result: { place: 1, tied: false },
    });
  });

  test("lists every draft newest first, and only the player's own", async () => {
    const ana = randomUUID();
    const first = await drafted({
      Ana: { id: ana, spent: 5 },
      Ben: { id: randomUUID(), spent: 5 },
    });
    const second = await drafted(
      { Ana: { id: ana, spent: 5 }, Cal: { id: randomUUID(), spent: 5 } },
      { completedAt: DONE + HOUR },
    );
    // Another room Ana isn't in.
    await drafted({ Dee: { id: randomUUID(), spent: 5 }, Eve: { id: randomUUID(), spent: 5 } });

    const { totals, rooms: listed } = await history.getHistory(ana);
    expect(listed.map((room) => room.code)).toEqual([second, first]);
    expect(totals.drafts).toBe(2);
  });

  test("says when lineups level on votes and spend share a place, and counts a shared 1st as a win", async () => {
    const [ana, ben, cal, dee] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const code = await drafted({
      Ana: { id: ana, spent: 10 },
      Ben: { id: ben, spent: 10 },
      Cal: { id: cal, spent: 25 },
      Dee: { id: dee, spent: 25 },
    });
    // No ballots, so spend alone places them: 1, 1, 3, 3.
    value(await voting.closeVoting(code, ana));

    const placed = async (id: string) => (await history.getHistory(id)).rooms[0]!.result;
    expect(await placed(ben)).toEqual({ place: 1, tied: true });
    expect(await placed(cal)).toEqual({ place: 3, tied: true });
    expect((await history.getHistory(ana)).totals.wins).toBe(1);
  });
});
