import { AUCTION_SETTINGS } from "@draft/game";
import { afterEach, expect, test, vi } from "vitest";
import { buildApp } from "../http/app.ts";
import type { Services } from "../services.ts";
import { RECOVERY_RETRY_MS } from "../socket/server.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { createRoom, join, newGuest, ready, type buildTestApp } from "../test/http.ts";
import { createTestServices } from "../test/services.ts";
import { connect, listen, settle } from "../test/socket.ts";
import { FakeTime } from "../test/time.ts";

const GRACE_MS = 5_000;
const BID_MS = AUCTION_SETTINGS.bidTimeoutSec.default * 1000;
const ACK_TIMEOUT_MS = 5_000;

/** One run of the API on the test database, as after a deploy or a crash. */
interface Boot {
  app: ReturnType<typeof buildTestApp>;
  services: Services;
  time: FakeTime;
  logs: { msg: string; code?: string }[];
}

const booted: Boot[] = [];
afterEach(async () => {
  for (const { app } of booted.splice(0)) await app.close();
});

/** Builds an app on `url` with its own fake clock, without making it ready. */
function boot(url: string, now = Date.now()): Boot {
  const time = new FakeTime(now);
  const services = createTestServices(
    url,
    { LOG_LEVEL: "info", RESUME_GRACE_MS: String(GRACE_MS) },
    { catalog: testCatalog(), clock: time.clock, scheduler: time },
  );
  const logs: Boot["logs"] = [];
  const app = buildApp(services, { logStream: { write: (line) => logs.push(JSON.parse(line)) } });
  app.addHook("onClose", () => services.close());
  const run = { app, services, time, logs };
  booted.push(run);
  return run;
}

/**
 * Stops a run's drafts like a crash would: nothing more is saved and no timer
 * fires, but nothing is tidied up either.
 */
async function crash({ services }: Boot) {
  for (const live of services.liveRooms.values()) await live.close();
  services.liveRooms.clear();
}

describeWithDatabase("restart recovery", () => {
  const db = useTestDatabase();

  /** A started two-player draft on `run`, with no live room: the server lost it at once. */
  async function startedRoom(run: Boot) {
    await run.app.ready();
    const ana = await newGuest(run.app);
    const ben = await newGuest(run.app);
    const { code } = await createRoom(run.app, ana, { displayName: "Ana" });
    await join(run.app, ben, code, "Ben");
    await ready(run.app, ben, code);
    const started = await run.services.rooms.startDraft(code, ana.playerId);
    if (!started.ok) throw new Error(started.error);
    return { code, ana, ben, state: started.value.state };
  }

  test("a draft with bids is picked back up: versions continue and a new bid is accepted", async () => {
    const first = boot(db.url);
    const url = await listen(first.app);
    const ana = await newGuest(first.app);
    const ben = await newGuest(first.app);
    const { code } = await createRoom(first.app, ana, { displayName: "Ana" });
    await join(first.app, ben, code, "Ben");
    await ready(first.app, ben, code);
    const socket = await connect(url, ana.token);
    await socket.timeout(ACK_TIMEOUT_MS).emitWithAck("room:join", { code });
    expect(await socket.timeout(ACK_TIMEOUT_MS).emitWithAck("room:start", { code })).toEqual({
      ok: true,
    });

    const live = first.services.liveRooms.get(code)!;
    const opener = live.state.lot!.openerId;
    const bidder = opener === ana.playerId ? ben : ana;
    expect(await live.act({ type: "open", playerId: opener, amount: 2 })).toEqual({ ok: true });
    expect(await live.act({ type: "bid", playerId: bidder.playerId, amount: 3 })).toEqual({
      ok: true,
    });
    const before = live.state;
    await crash(first);

    // Back a minute after the bid countdown ran out.
    const second = boot(db.url, first.time.now + BID_MS + 60_000);
    const url2 = await listen(second.app);
    const recovered = second.services.liveRooms.get(code)!;
    expect(recovered.version).toBe(4);
    expect(recovered.state).toEqual({
      ...before,
      lot: { ...before.lot!, deadline: second.time.now + GRACE_MS },
    });
    const { rows } = await db.pool.query<{ type: string }>(
      "select e.type from room_events e join rooms r on r.id = e.room_id where r.code = $1 and e.version = 4",
      [code],
    );
    expect(rows).toEqual([{ type: "resume" }]);

    // Players rejoin and get the draft, and play carries on from there.
    const rejoined = await connect(url2, ana.token);
    const ack = await rejoined.timeout(ACK_TIMEOUT_MS).emitWithAck("room:join", { code });
    expect(ack).toMatchObject({ ok: true, draft: { version: 4 } });
    expect(await recovered.act({ type: "bid", playerId: opener, amount: 4 })).toEqual({ ok: true });
    expect(recovered.version).toBe(5);
    expect(recovered.state.lot!.highBid).toEqual({ playerId: opener, amount: 4 });
  });

  test("a lot whose countdown ran out while the server was down is awarded only after the grace", async () => {
    const first = boot(db.url);
    const { code, state } = await startedRoom(first);
    const opener = state.lot!.openerId;

    const second = boot(db.url, state.lot!.deadline + 30_000);
    await second.app.ready();
    const live = second.services.liveRooms.get(code)!;
    expect(live.state.lot).toMatchObject({ phase: "opening", openerId: opener });

    second.time.advance(GRACE_MS - 1);
    await settle();
    expect(live.state.lot).toMatchObject({ phase: "opening" });
    expect(live.version).toBe(2);

    second.time.advance(1);
    // The opener never acted, so they open at the $1 minimum.
    await vi.waitFor(() =>
      expect(live.state.lot).toMatchObject({ phase: "bidding", highBid: { amount: 1 } }),
    );
  });

  test("a corrupt snapshot is logged and skipped, and the other drafts recover", async () => {
    const first = boot(db.url);
    const bad = await startedRoom(first);
    const good = await startedRoom(first);
    await db.pool.query(
      'update room_state set state = \'{"phase": "drafting"}\' where room_id = (select id from rooms where code = $1)',
      [bad.code],
    );

    const second = boot(db.url, Date.now());
    await second.app.ready();
    expect(second.services.liveRooms.has(bad.code)).toBe(false);
    expect(second.services.liveRooms.has(good.code)).toBe(true);
    expect(second.logs).toContainEqual(
      expect.objectContaining({ msg: "draft recovery skipped a bad snapshot", code: bad.code }),
    );

    // Its owner can still delete it.
    const response = await second.app.inject({
      method: "DELETE",
      url: `/api/rooms/${bad.code}`,
      headers: { authorization: `Bearer ${bad.ana.token}` },
      remoteAddress: bad.ana.ip,
    });
    expect(response.statusCode).toBe(204);
  });

  test("a finished draft isn't picked back up", async () => {
    const first = boot(db.url);
    const { code } = await startedRoom(first);
    await db.pool.query(
      "update rooms set status = 'voting', ballot_format = 'head_to_head', voting_opens_at = now() where code = $1",
      [code],
    );
    const second = boot(db.url);
    await second.app.ready();
    expect(second.services.liveRooms.has(code)).toBe(false);
  });
});

describeWithDatabase("while the drafts can't be loaded", () => {
  const db = useTestDatabase();

  test("health says recovering, joins fail, and loading is retried until it works", async () => {
    const setup = boot(db.url);
    const { code } = await (async () => {
      await setup.app.ready();
      const ana = await newGuest(setup.app);
      const ben = await newGuest(setup.app);
      const room = await createRoom(setup.app, ana, { displayName: "Ana" });
      await join(setup.app, ben, room.code, "Ben");
      await ready(setup.app, ben, room.code);
      const started = await setup.services.rooms.startDraft(room.code, ana.playerId);
      if (!started.ok) throw new Error(started.error);
      return { code: room.code, ana };
    })();

    // The database answers, but loading the drafts fails.
    await db.pool.query("alter table room_state rename to room_state_away");
    const run = boot(db.url);
    const url = await listen(run.app);
    const health = () => run.app.inject({ method: "GET", url: "/health" });
    expect((await health()).statusCode).toBe(503);
    expect((await health()).json()).toEqual({ status: "recovering" });
    expect(run.logs).toContainEqual(
      expect.objectContaining({ msg: "loading drafts to recover failed, retrying" }),
    );

    // Rather than telling players the draft is lost.
    const guest = await newGuest(run.app);
    const socket = await connect(url, guest.token);
    expect(await socket.timeout(ACK_TIMEOUT_MS).emitWithAck("room:join", { code })).toEqual({
      ok: false,
      code: "internal_error",
    });

    await db.pool.query("alter table room_state_away rename to room_state");
    // Health turns 200 once every room has resumed, which is after the room is
    // back in liveRooms: wait for the health itself, not the room.
    await vi.waitFor(async () => expect((await health()).statusCode).toBe(200), {
      timeout: RECOVERY_RETRY_MS * 3,
    });
    expect(run.services.liveRooms.has(code)).toBe(true);
  });
});
