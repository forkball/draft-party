import type { DraftActionAck, DraftActionPayload, DraftUpdatePayload, DraftView } from "@draft/api";
import { LINEUP_SIZE, nextDeadline, type DraftState } from "@draft/game";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../http/app.ts";
import type { Services } from "../services.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { buildTestApp, createRoom, join, newGuest, ready, type TestGuest } from "../test/http.ts";
import { createTestServices } from "../test/services.ts";
import { connect, listen, next, record, settle, type ClientSocket } from "../test/socket.ts";
import { FakeTime } from "../test/time.ts";

const ACK_TIMEOUT_MS = 5_000;
const NAMES = ["Ana", "Ben", "Cal"];

type ActionEvent = "draft:setOffer" | "draft:open" | "draft:bid";

/** Sends a draft action and waits for its acknowledgement. */
function act(
  socket: ClientSocket,
  event: ActionEvent,
  payload: DraftActionPayload,
): Promise<DraftActionAck> {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, payload);
}

/** The view must never let a client work out what comes next, or carry the artists again. */
function expectNoSecrets(view: DraftView) {
  expect(view).not.toHaveProperty("rngState");
  expect(view).not.toHaveProperty("pool");
  expect(view).not.toHaveProperty("artists");
}

describeWithDatabase("the live draft over sockets", () => {
  const db = useTestDatabase();
  let time: FakeTime;
  let services: Services;
  let app: ReturnType<typeof buildTestApp>;
  let url: string;

  // An app per test, so each test's countdowns are the only ones on its fake clock.
  beforeEach(async () => {
    time = new FakeTime(Date.now());
    services = createTestServices(
      db.url,
      {},
      { catalog: testCatalog(), clock: time.clock, scheduler: time },
    );
    app = buildApp(services);
    app.addHook("onClose", () => services.close());
    url = await listen(app);
  });
  afterEach(async () => {
    await app.close();
    // The next test's app would pick these drafts back up, and their countdowns
    // would share its fake clock.
    await db.pool.query("delete from rooms where status = 'drafting'");
  });

  interface Seat {
    guest: TestGuest;
    name: string;
    socket: ClientSocket;
    events: ReturnType<typeof record>;
  }

  /** A started draft: `players` guests, each connected and in the room, and who sits where. */
  async function draft(players = 2) {
    const guests = await Promise.all(NAMES.slice(0, players).map(() => newGuest(app)));
    const { code } = await createRoom(app, guests[0]!, { displayName: NAMES[0] });
    for (const [i, guest] of guests.entries()) {
      if (i === 0) continue;
      await join(app, guest, code, NAMES[i]!);
      await ready(app, guest, code);
    }

    const seats: Seat[] = [];
    for (const [i, guest] of guests.entries()) {
      const socket = await connect(url, guest.token);
      const ack = await socket.timeout(ACK_TIMEOUT_MS).emitWithAck("room:join", { code });
      if (!ack.ok) throw new Error(ack.code);
      seats.push({ guest, name: NAMES[i]!, socket, events: record(socket) });
    }
    const started = next(seats[0]!.socket, "draft:started");
    const ack = await seats[0]!.socket.timeout(ACK_TIMEOUT_MS).emitWithAck("room:start", { code });
    if (!ack.ok) throw new Error(ack.code);
    const { draft: snapshot } = await started;

    // The draft order is random: seats by player ID, and the first lot's opener.
    const byId = new Map(seats.map((seat) => [seat.guest.playerId, seat]));
    const ordered = snapshot.view.order.map((id) => byId.get(id)!);
    return { code, seats, ordered, opener: ordered[0]!, snapshot };
  }

  /** What's saved for the room: its state and version, and its event log. */
  async function saved(code: string) {
    const { rows: states } = await db.pool.query<{ version: number; state: DraftState }>(
      "select s.version, s.state from room_state s join rooms r on r.id = s.room_id where r.code = $1",
      [code],
    );
    const { rows: events } = await db.pool.query<{ version: number; type: string; payload: never }>(
      `select e.version, e.type, e.payload from room_events e join rooms r on r.id = e.room_id
       where r.code = $1 order by e.version`,
      [code],
    );
    const { rows: picks } = await db.pool.query<{
      player_id: string;
      price: number;
      lot_number: number;
    }>(
      `select p.* from lineup_picks p join rooms r on r.id = p.room_id
       where r.code = $1 order by p.lot_number`,
      [code],
    );
    const { rows: rooms } = await db.pool.query<{
      status: string;
      draft_completed_at: Date | null;
    }>("select status, draft_completed_at from rooms where code = $1", [code]);
    return { ...states[0]!, events, picks, room: rooms[0]! };
  }

  /**
   * Fires the room's next countdown, and waits for the update it causes. Updates
   * on different sockets can arrive in any order, so it waits for the version.
   */
  function expire(socket: ClientSocket): Promise<DraftUpdatePayload> {
    const [live] = services.liveRooms.values();
    const version = live!.version + 1;
    const update = new Promise<DraftUpdatePayload>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no update ${version}`)), ACK_TIMEOUT_MS);
      const listener = (payload: DraftUpdatePayload) => {
        if (payload.version < version) return;
        clearTimeout(timer);
        socket.off("draft:update", listener);
        resolve(payload);
      };
      socket.on("draft:update", listener);
    });
    time.runNext();
    return update;
  }

  test("opening, bidding and winning a lot each send an update, saved first", async () => {
    const { code, opener, ordered } = await draft(2);
    const bidder = ordered[1]!;
    const live = services.liveRooms.get(code)!;

    const opened = next(bidder.socket, "draft:update");
    expect(await act(opener.socket, "draft:open", { code, amount: 2 })).toEqual({ ok: true });
    const openedUpdate = await opened;
    expect(openedUpdate).toMatchObject({
      version: 2,
      events: [{ type: "opened", playerId: opener.guest.playerId, amount: 2 }],
      serverNow: time.now,
    });
    expect(openedUpdate.view.lot).toMatchObject({ phase: "bidding", highBid: { amount: 2 } });
    expect(await saved(code)).toMatchObject({ version: 2, state: live.state });

    time.advance(1_000);
    const bidAt = time.now;
    const bid = next(opener.socket, "draft:update");
    expect(await act(bidder.socket, "draft:bid", { code, amount: 3 })).toEqual({ ok: true });
    expect(await bid).toMatchObject({
      version: 3,
      events: [{ type: "bidAccepted", playerId: bidder.guest.playerId, amount: 3 }],
    });
    expect(await saved(code)).toMatchObject({ version: 3, state: live.state });

    // Nobody bids again: the countdown runs out with no client action, and the bidder wins.
    const won = await expire(opener.socket);
    expect(won).toMatchObject({
      version: 4,
      events: [{ type: "lotWon", playerId: bidder.guest.playerId, price: 3 }],
    });
    expect(won.view.players[bidder.guest.playerId]).toMatchObject({ budget: 27 });
    const afterWin = await saved(code);
    expect(afterWin).toMatchObject({ version: 4, state: live.state });
    expect(afterWin.picks).toEqual([
      expect.objectContaining({ player_id: bidder.guest.playerId, price: 3, lot_number: 1 }),
    ]);

    // Every change is in the log, with what's needed to replay it.
    expect(afterWin.events.map((e) => [e.version, e.type])).toEqual([
      [1, "draftStarted"],
      [2, "open"],
      [3, "bid"],
      [4, "tick"],
    ]);
    expect(afterWin.events[2]!.payload).toEqual({
      action: { type: "bid", playerId: bidder.guest.playerId, amount: 3 },
      now: bidAt,
      events: [expect.objectContaining({ type: "bidAccepted" })],
    });

    // Both players got every update, in order.
    for (const seat of ordered) {
      expect(seat.events.of("draft:update").map((u) => u.version)).toEqual([2, 3, 4]);
    }
  });

  test("a pass that leaves nobody to outbid wins the lot at once, and is saved", async () => {
    const { code, opener, ordered } = await draft(3);
    const [ben, cal] = [ordered[1]!, ordered[2]!];
    await act(opener.socket, "draft:open", { code, amount: 2 });
    const pass = (seat: Seat, event: "draft:pass" | "draft:fold") =>
      seat.socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, { code });

    const passed = next(opener.socket, "draft:update");
    expect(await pass(ben, "draft:pass")).toEqual({ ok: true });
    expect((await passed).events).toEqual([{ type: "passed", playerId: ben.guest.playerId }]);
    expect(await pass(ben, "draft:pass")).toEqual({ ok: false, code: "passed" });
    expect(await act(ben.socket, "draft:bid", { code, amount: 3 })).toEqual({
      ok: false,
      code: "passed",
    });

    const won = next(ben.socket, "draft:update");
    expect(await pass(cal, "draft:fold")).toEqual({ ok: true });
    expect((await won).events).toEqual([
      { type: "folded", playerId: cal.guest.playerId },
      expect.objectContaining({ type: "lotWon", playerId: opener.guest.playerId, price: 2 }),
    ]);
    const after = await saved(code);
    expect(after.events.map((e) => e.type)).toEqual(["draftStarted", "open", "pass", "fold"]);
    expect(after.picks).toEqual([
      expect.objectContaining({ player_id: opener.guest.playerId, price: 2, lot_number: 1 }),
    ]);
  });

  test("of two equal bids sent at once, exactly one is accepted and the other is too low", async () => {
    const { code, opener, ordered } = await draft(3);
    await act(opener.socket, "draft:open", { code, amount: 1 });

    const [ben, cal] = [ordered[1]!, ordered[2]!];
    const acks = await Promise.all([
      act(ben.socket, "draft:bid", { code, amount: 4 }),
      act(cal.socket, "draft:bid", { code, amount: 4 }),
    ]);
    expect(acks.map((ack) => (ack.ok ? "ok" : ack.code)).sort()).toEqual(["ok", "too_low"]);
    const winner = acks[0]!.ok ? ben : cal;
    expect(services.liveRooms.get(code)!.state.lot!.highBid).toEqual({
      playerId: winner.guest.playerId,
      amount: 4,
    });
    expect((await saved(code)).version).toBe(3);
  });

  test("a rejected action is acknowledged with the rules' reason and saves nothing", async () => {
    const { code, opener, ordered } = await draft(2);
    const other = ordered[1]!;
    const cases: [ClientSocket, ActionEvent, number, string][] = [
      [other.socket, "draft:open", 1, "not_opener"],
      [other.socket, "draft:setOffer", 1, "not_opener"],
      [other.socket, "draft:bid", 1, "wrong_phase"],
      [opener.socket, "draft:open", 31, "over_budget"],
    ];
    for (const [socket, event, amount, reason] of cases) {
      expect(await act(socket, event, { code, amount })).toEqual({ ok: false, code: reason });
    }
    await settle();
    const after = await saved(code);
    expect(after.version).toBe(1);
    expect(after.events).toHaveLength(1);
    for (const seat of ordered) expect(seat.events.of("draft:update")).toEqual([]);
  });

  test("a bid from someone who isn't playing is refused", async () => {
    const { code } = await draft(2);
    const stranger = await connect(url, (await newGuest(app)).token);
    expect(await act(stranger, "draft:bid", { code, amount: 1 })).toEqual({
      ok: false,
      code: "unknown_player",
    });
  });

  test("an action for a room with no draft running gets draft_not_running", async () => {
    const guest = await newGuest(app);
    const { code } = await createRoom(app, guest, { displayName: "Ana" });
    const socket = await connect(url, guest.token);
    expect(await act(socket, "draft:bid", { code, amount: 1 })).toEqual({
      ok: false,
      code: "draft_not_running",
    });
  });

  test("when saving fails, nothing is broadcast, nothing changes, and the client gets server_error", async () => {
    const { code, opener, ordered } = await draft(2);
    const live = services.liveRooms.get(code)!;
    const before = live.state;
    await db.pool.query(`
      create function fail_room_events() returns trigger language plpgsql as
        $$ begin raise exception 'the database is down'; end $$;
      create trigger fail_room_events before insert on room_events
        for each row execute function fail_room_events();
    `);
    try {
      expect(await act(opener.socket, "draft:open", { code, amount: 2 })).toEqual({
        ok: false,
        code: "server_error",
      });
      await settle();
      for (const seat of ordered) expect(seat.events.of("draft:update")).toEqual([]);
      expect(live.state).toBe(before);
      expect(live.version).toBe(1);
      // The state's update was rolled back with the event's insert.
      expect(await saved(code)).toMatchObject({ version: 1, state: before });
    } finally {
      await db.pool.query(
        "drop trigger fail_room_events on room_events; drop function fail_room_events();",
      );
    }
    // Once the database is back, the same action goes through.
    expect(await act(opener.socket, "draft:open", { code, amount: 2 })).toEqual({ ok: true });
  });

  test("the opener's offer field is saved, kept from the others, and submitted when time runs out", async () => {
    const { code, opener, ordered } = await draft(2);
    const other = ordered[1]!;
    const forOther = next(other.socket, "draft:update");
    const forOpener = next(opener.socket, "draft:update");
    expect(await act(opener.socket, "draft:setOffer", { code, amount: 4 })).toEqual({ ok: true });

    const openerUpdate = await forOpener;
    expect(openerUpdate.view.lot!.offerField).toBe(4);
    expect(openerUpdate.events).toEqual([
      { type: "offerChanged", playerId: opener.guest.playerId, amount: 4 },
    ]);
    const otherUpdate = await forOther;
    expect(otherUpdate.version).toBe(openerUpdate.version);
    expect(otherUpdate.view.lot).not.toHaveProperty("offerField");
    // Not under any name: the events don't give it away either.
    expect(otherUpdate.events).toEqual([]);
    expect(JSON.stringify(otherUpdate)).not.toContain('"offerField"');
    expect((await saved(code)).state.lot!.offerField).toBe(4);

    // The opener never presses Open: their offer is submitted at the deadline.
    const opened = await expire(other.socket);
    expect(opened.events).toEqual([
      expect.objectContaining({ type: "opened", playerId: opener.guest.playerId, amount: 4 }),
    ]);
  });

  test("an opener who never acts opens at $0", async () => {
    const { opener, ordered } = await draft(2);
    const opened = await expire(ordered[1]!.socket);
    expect(opened.view.lot).toMatchObject({
      phase: "bidding",
      highBid: { playerId: opener.guest.playerId, amount: 0 },
    });
  });

  test("a player who reconnects mid-draft gets the current view and keeps getting updates", async () => {
    const { code, opener, ordered } = await draft(2);
    const other = ordered[1]!;
    await act(opener.socket, "draft:open", { code, amount: 2 });

    // While they're away, the draft carries on: the opener wins the lot.
    other.socket.disconnect();
    await expire(opener.socket);

    const again = await connect(url, other.guest.token);
    const ack = await again.timeout(ACK_TIMEOUT_MS).emitWithAck("room:join", { code });
    if (!ack.ok) throw new Error(ack.code);
    const live = services.liveRooms.get(code)!;
    expect(ack.draft).toMatchObject({ version: 3, view: live.view(other.guest.playerId) });
    expect(ack.draft!.view.players[opener.guest.playerId]!.lineup).toHaveLength(1);
    expectNoSecrets(ack.draft!.view);

    // The next lot starts, with them as its opener.
    const started = await expire(again);
    expect(started).toMatchObject({
      version: 4,
      view: { lot: { openerId: other.guest.playerId } },
    });
    expect(await act(again, "draft:open", { code, amount: 1 })).toEqual({ ok: true });
  });

  test("a full 3-player draft completes, saves 15 picks, moves to voting and leaves the registry", async () => {
    const { code, ordered, snapshot } = await draft(3);
    const watcher = ordered[0]!;
    const roomUpdated = next(watcher.socket, "room:updated", 10_000);

    // A few lots with bidding, the rest decided by the countdowns alone.
    let last: DraftUpdatePayload | undefined;
    for (let lot = 0; lot < 3; lot++) {
      const view = last?.view ?? snapshot.view;
      const opener = ordered.find((seat) => seat.guest.playerId === view.lot!.openerId)!;
      const bidder = ordered.find((seat) => seat !== opener)!;
      await act(opener.socket, "draft:open", { code, amount: 1 });
      await act(bidder.socket, "draft:bid", { code, amount: 2 });
      await expire(watcher.socket); // won
      last = await expire(watcher.socket); // the next lot starts
    }
    while (last!.view.phase !== "complete") last = await expire(watcher.socket);

    expect(last!.events.at(-1)).toEqual({ type: "draftCompleted" });
    expect(last!.view.lot).toBeNull();
    for (const player of Object.values(last!.view.players)) {
      expect(player.lineup).toHaveLength(LINEUP_SIZE);
    }

    const after = await saved(code);
    expect(after.version).toBe(last!.version);
    expect(after.picks).toHaveLength(3 * LINEUP_SIZE);
    expect(after.picks.map((p) => p.lot_number)).toEqual(
      Array.from({ length: 15 }, (_, i) => i + 1),
    );
    expect(after.room.status).toBe("voting");
    expect(after.room.draft_completed_at).toEqual(expect.any(Date));
    // One event per version, none missing.
    expect(after.events.map((e) => e.version)).toEqual(
      Array.from({ length: last!.version }, (_, i) => i + 1),
    );

    expect(services.liveRooms.has(code)).toBe(false);
    expect(nextDeadline(after.state)).toBeUndefined();
    expect(time.pending).toEqual([]);
    expect((await roomUpdated).room.status).toBe("voting");

    // Every player got every update, and no view had the generator, the pool or the artists.
    for (const seat of ordered) {
      const updates = seat.events.of("draft:update");
      expect(updates.map((u) => u.version)).toEqual(
        Array.from({ length: last!.version - 1 }, (_, i) => i + 2),
      );
      for (const update of updates) expectNoSecrets(update.view);
    }

    // Joining now gets the room, voting, and no draft.
    const ack = await watcher.socket.timeout(ACK_TIMEOUT_MS).emitWithAck("room:join", { code });
    expect(ack).toMatchObject({ ok: true, room: { status: "voting" }, draft: null });
    expect(await act(watcher.socket, "draft:bid", { code, amount: 1 })).toEqual({
      ok: false,
      code: "draft_not_running",
    });
  });

  describe("shutting down", () => {
    test("saves and broadcasts queued actions before closing, and refuses new ones", async () => {
      const { code, opener, ordered } = await draft(2);
      const bidder = ordered[1]!;
      const live = services.liveRooms.get(code)!;

      // Hold the room's saved state, so the actions queue up behind the first save.
      const blocker = await db.pool.connect();
      try {
        await blocker.query("begin");
        await blocker.query(
          "select 1 from room_state s join rooms r on r.id = s.room_id where r.code = $1 for update",
          [code],
        );
        const queued = [
          act(opener.socket, "draft:open", { code, amount: 1 }),
          act(bidder.socket, "draft:bid", { code, amount: 2 }),
        ];
        await settle();

        const closed = app.close();
        await settle();
        // Closing waits for the queue.
        expect(services.liveRooms.get(code)!.version).toBe(1);
        expect(await act(bidder.socket, "draft:bid", { code, amount: 5 })).toEqual({
          ok: false,
          code: "server_error",
        });

        await blocker.query("commit");
        expect(await Promise.all(queued)).toEqual([{ ok: true }, { ok: true }]);
        await closed;
      } finally {
        blocker.release();
      }
      expect(live.version).toBe(3);
      expect(bidder.events.of("draft:update").map((u) => u.version)).toEqual([2, 3]);
      expect(await saved(code)).toMatchObject({ version: 3, state: live.state });
    });
  });
});
