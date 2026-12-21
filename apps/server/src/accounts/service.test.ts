import { randomUUID } from "node:crypto";
import type { RoomSettingsPatch } from "@draft/api";
import { beforeAll, describe, expect, test } from "vitest";
import { RoomEvents } from "../shared/room-events.ts";
import { createRoomService, type RoomService } from "../rooms/service.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase, withFailingWrites } from "../test/database.ts";
import { finishDraft } from "../test/voting.ts";
import { createVotingService, type VotingService } from "../voting/service.ts";
import { createAccountService, type AccountService } from "./service.ts";
import { value } from "../test/result.ts";

const DONE = Date.parse("2026-11-18T12:00:00Z");
const PASSWORD = "correct horse";

describeWithDatabase("account service", () => {
  const db = useTestDatabase();
  let rooms: RoomService;
  let voting: VotingService;
  let accounts: AccountService;

  /** The rooms the room server was told changed. */
  let changed: string[] = [];
  beforeAll(() => {
    const events = new RoomEvents();
    events.on("roomChanged", (code) => changed.push(code));
    const clock = () => DONE + 60_000;
    rooms = createRoomService({ db: db.pool, events, catalog: testCatalog(), clock });
    voting = createVotingService({ db: db.pool, events, clock });
    accounts = createAccountService({ db: db.pool, events });
  });

  let count = 0;
  /** An account with its own player, as if signed up on another device. */
  async function newAccount() {
    count++;
    const login = `player${count}`;
    const account = value(
      await accounts.signUp(randomUUID(), {
        username: login,
        email: `${login}@example.com`,
        password: PASSWORD,
      }),
    );
    return { login, playerId: account.playerId };
  }

  const signIn = (login: string, guest: string | null, password = PASSWORD) =>
    accounts.signIn({ login, password }, guest);

  /** A room of the given players, the first its owner, in the lobby. */
  async function lobby(players: string[], settings: RoomSettingsPatch = {}) {
    const [owner, ...others] = players;
    const { code } = value(await rooms.createRoom(owner!, "P0", settings));
    for (const [index, id] of others.entries()) {
      value(await rooms.joinRoom(code, id, `P${index + 1}`));
    }
    return code;
  }

  /** A room of the given players whose draft has finished, so it's voting. */
  async function finished(players: string[], settings: RoomSettingsPatch = {}) {
    const code = await lobby(players, settings);
    await finishDraft(db.pool, rooms, {
      code,
      ownerId: players[0]!,
      spent: Object.fromEntries(players.map((id, index) => [id, 10 + index])),
      completedAt: DONE,
    });
    return code;
  }

  /** Every place a player ID is stored, and how many rows name `playerId` in each. */
  async function footprint(playerId: string) {
    const { rows } = await db.pool.query<Record<string, number>>(
      `select
        (select count(*)::int from rooms where owner_player_id = $1::uuid) as owner,
        (select count(*)::int from room_players where player_id = $1) as seats,
        (select count(*)::int from lineup_picks where player_id = $1) as picks,
        (select count(*)::int from ballots where voter_player_id = $1) as ballots,
        (select count(*)::int from ballots where strpos(ranking::text, $1::text) > 0) as rankings,
        (select count(*)::int from abstentions where player_id = $1) as abstentions,
        (select count(*)::int from room_state where strpos(state::text, $1::text) > 0) as states,
        (select count(*)::int from room_events where strpos(payload::text, $1::text) > 0) as events,
        (select count(*)::int from artist_suggestions where player_id = $1) as suggestions`,
      [playerId],
    );
    return rows[0]!;
  }

  const roomCodesOf = async (playerId: string) =>
    (await rooms.listRoomsForPlayer(playerId)).map((room) => room.code).sort();

  describe("names stored before invisible characters were refused", () => {
    test("come back cleaned, and null when nothing visible is left", async () => {
      const { login, playerId } = await newAccount();
      const setName = (name: string) =>
        db.pool.query("update accounts set display_name = $2 where player_id = $1", [
          playerId,
          name,
        ]);

      await setName("A\u200bna\u202e");
      expect(value(await signIn(login, null)).displayName).toBe("Ana");

      await setName("\u200b\u200b");
      expect(value(await signIn(login, null)).displayName).toBeNull();
    });
  });

  describe("signIn with a guest", () => {
    test("moves a finished room the guest owns: seat, lineup, ballots and the draft", async () => {
      const { login, playerId } = await newAccount();
      const [guest, ben, cal] = [randomUUID(), randomUUID(), randomUUID()];
      const code = await finished([guest, ben, cal]);
      value(await voting.submitBallot(code, guest, [ben, cal, guest]));
      value(await voting.submitBallot(code, ben, [guest, cal, ben]));
      const before = await footprint(guest);
      expect(before).toMatchObject({ owner: 1, seats: 1, picks: 1, ballots: 1, rankings: 2 });
      expect(before.states).toBe(1);
      expect(before.events).toBeGreaterThan(0);

      value(await signIn(login, guest));

      const after = await footprint(playerId);
      expect(after).toEqual({ ...before, suggestions: 0 });
      expect(Object.values(await footprint(guest)).every((n) => n === 0)).toBe(true);

      const view = value(await rooms.getRoom(code, playerId));
      expect(view.you).toEqual({ playerId, joined: true, isOwner: true });
      const ballot = value(await voting.getBallot(code, playerId));
      expect(ballot.you.ballot?.ranking).toEqual([ben, cal, playerId]);
      expect(value(await voting.getBallot(code, ben)).you.ballot?.ranking).toEqual([
        playerId,
        cal,
        ben,
      ]);
      const votes = value(await voting.getVotes(code, playerId));
      expect(votes.ballots).toBe(2);
    });

    test("moves an abstention with its seat, in a room someone else owns", async () => {
      const { login, playerId } = await newAccount();
      const [ana, guest] = [randomUUID(), randomUUID()];
      const code = await finished([ana, guest]);
      value(await voting.abstain(code, guest));

      value(await signIn(login, guest));

      const view = value(await rooms.getRoom(code, playerId));
      expect(view.you).toEqual({ playerId, joined: true, isOwner: false });
      expect(value(await voting.getBallot(code, playerId)).you.abstained).toBe(true);
      expect(await footprint(guest)).toMatchObject({ seats: 0, abstentions: 0 });
    });

    test("moves a lobby room the guest owns, or is ready in, and tells the room server", async () => {
      const { login, playerId } = await newAccount();
      const [guest, ana] = [randomUUID(), randomUUID()];
      const owned = await lobby([guest, randomUUID()]);
      const joined = await lobby([ana, guest]);
      value(await rooms.updatePlayer(joined, guest, { ready: true }));
      changed = [];

      value(await signIn(login, guest));

      expect(await roomCodesOf(playerId)).toEqual([owned, joined].sort());
      expect(await roomCodesOf(guest)).toEqual([]);
      expect(value(await rooms.getRoom(owned, playerId)).you).toEqual({
        playerId,
        joined: true,
        isOwner: true,
      });
      const room = value(await rooms.getRoom(joined, playerId));
      expect(room.players.find((p) => p.playerId === playerId)).toMatchObject({ ready: true });
      expect([...changed].sort()).toEqual([owned, joined].sort());
    });

    test("moves a lobby room the guest hosts from its shared display, still without a seat", async () => {
      const { login, playerId } = await newAccount();
      const guest = randomUUID();
      const { code } = value(await rooms.createRoom(guest, undefined));

      value(await signIn(login, guest));

      expect(await roomCodesOf(playerId)).toEqual([code]);
      expect(value(await rooms.getRoom(code, playerId)).you).toEqual({
        playerId,
        joined: false,
        isOwner: true,
      });
    });

    test("leaves a room mid-draft with the guest, and doesn't announce it", async () => {
      const { login, playerId } = await newAccount();
      const guest = randomUUID();
      const drafting = await lobby([randomUUID(), guest]);
      await db.pool.query("update rooms set status = 'drafting' where code = $1", [drafting]);
      changed = [];

      value(await signIn(login, guest));

      expect(await roomCodesOf(guest)).toEqual([drafting]);
      expect(await roomCodesOf(playerId)).toEqual([]);
      expect(changed).toEqual([]);
    });

    test("leaves a lobby the account is also in with the guest, both seats intact", async () => {
      const { login, playerId } = await newAccount();
      const guest = randomUUID();
      const code = await lobby([playerId, guest]);
      changed = [];

      value(await signIn(login, guest));

      expect(await roomCodesOf(guest)).toEqual([code]);
      expect(await roomCodesOf(playerId)).toEqual([code]);
      expect(changed).toEqual([]);
    });

    test("doesn't announce finished rooms: nobody is waiting in them", async () => {
      const { login } = await newAccount();
      const guest = randomUUID();
      await finished([guest, randomUUID()]);
      changed = [];

      value(await signIn(login, guest));

      expect(changed).toEqual([]);
    });

    test("leaves a room the account is also a player in with the guest, both seats intact", async () => {
      const { login, playerId } = await newAccount();
      const [guest, cal] = [randomUUID(), randomUUID()];
      const code = await finished([guest, playerId, cal]);
      value(await voting.submitBallot(code, guest, [playerId, cal, guest]));
      value(await voting.abstain(code, playerId));
      const before = { guest: await footprint(guest), account: await footprint(playerId) };

      value(await signIn(login, guest));

      expect(await footprint(guest)).toEqual(before.guest);
      expect(await footprint(playerId)).toEqual(before.account);
      expect(value(await rooms.getRoom(code, guest)).you?.joined).toBe(true);
    });

    test("leaves a room the account voted in as the crowd with the guest", async () => {
      const { login, playerId } = await newAccount();
      const [guest, ben, cal] = [randomUUID(), randomUUID(), randomUUID()];
      const code = await finished([guest, ben, cal], { votingAudience: "link" });
      value(await voting.submitBallot(code, playerId, [ben, guest, cal]));

      value(await signIn(login, guest));

      expect(await footprint(guest)).toMatchObject({ seats: 1, owner: 1 });
      expect(value(await voting.getBallot(code, playerId)).you.voterKind).toBe("crowd");
    });

    test("leaves the guest's crowd ballot in a room the account plays in, and moves the rest", async () => {
      const { login, playerId } = await newAccount();
      const guest = randomUUID();
      const link = { votingAudience: "link" } as const;
      const theirs = await finished([playerId, randomUUID(), randomUUID()], link);
      const other = await finished([randomUUID(), randomUUID(), randomUUID()], link);
      for (const code of [theirs, other]) {
        const { lineups } = value(await voting.getBallot(code, guest));
        value(
          await voting.submitBallot(
            code,
            guest,
            lineups.map((l) => l.playerId),
          ),
        );
      }

      value(await signIn(login, guest));

      // Moving it would give a player a ballot that ranks their own lineup.
      expect(value(await voting.getBallot(theirs, playerId)).you.ballot).toBeNull();
      expect(value(await voting.getBallot(theirs, guest)).you.ballot).not.toBeNull();
      const moved = value(await voting.getBallot(other, playerId)).you;
      expect(moved.voterKind).toBe("crowd");
      expect(moved.ballot).not.toBeNull();
      expect((await footprint(guest)).ballots).toBe(1);
    });

    test("still signs in when the move fails, leaving the rooms with the guest", async () => {
      const { login, playerId } = await newAccount();
      const [guest, ben] = [randomUUID(), randomUUID()];
      await finished([guest, ben]);
      const before = await footprint(guest);
      // Any failure inside the move's transaction will do.
      await withFailingWrites(db.pool, { table: "room_players", on: "update" }, async () => {
        const signedIn = value(await signIn(login, guest));
        expect(signedIn.playerId).toBe(playerId);
        expect(signedIn.guestRoomsError).toBeInstanceOf(Error);
      });
      expect(await footprint(guest)).toEqual(before);
    });

    test("leaves the guest's artist suggestions with the guest", async () => {
      const { login, playerId } = await newAccount();
      const guest = randomUUID();
      await db.pool.query(
        "insert into artist_suggestions (player_id, kind, note) values ($1, 'other', 'More jazz')",
        [guest],
      );

      value(await signIn(login, guest));

      expect((await footprint(playerId)).suggestions).toBe(0);
      expect((await footprint(guest)).suggestions).toBe(1);
    });

    test("moves nothing for a wrong password", async () => {
      const { login } = await newAccount();
      const guest = randomUUID();
      await finished([guest, randomUUID()]);
      const before = await footprint(guest);

      expect(await signIn(login, guest, `${PASSWORD}!`)).toEqual({
        ok: false,
        error: "invalid_credentials",
      });
      expect(await footprint(guest)).toEqual(before);
    });

    test("moves nothing when the guest is itself an account", async () => {
      const one = await newAccount();
      const two = await newAccount();
      const code = await finished([one.playerId, randomUUID()]);

      value(await signIn(two.login, one.playerId));

      expect(await roomCodesOf(one.playerId)).toEqual([code]);
      expect(await roomCodesOf(two.playerId)).toEqual([]);
    });

    test("signing in twice with the same guest moves the rooms once", async () => {
      const { login, playerId } = await newAccount();
      const guest = randomUUID();
      const code = await finished([guest, randomUUID()]);

      await Promise.all([signIn(login, guest), signIn(login, guest)]);

      expect(await roomCodesOf(playerId)).toEqual([code]);
      expect((await footprint(playerId)).seats).toBe(1);
    });
  });
});
