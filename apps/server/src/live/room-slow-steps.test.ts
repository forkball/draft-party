import { describe, expect, test, vi } from "vitest";
import { ANA, BEN, flush, setup, T0 } from "../test/live-room.ts";

const SLOW_MS = 250;

describe("LiveRoom slow steps", () => {
  test("a step that reaches the threshold is logged with where its time went", async () => {
    const { room, store, time, deps } = setup(undefined, { slowStepMs: SLOW_MS });
    store.hold = true;
    const ack = room.act({ type: "open", playerId: ANA, amount: 2 });
    await flush();
    time.advance(SLOW_MS);
    store.release();
    expect(await ack).toEqual({ ok: true });

    expect(deps.log.warn).toHaveBeenCalledOnce();
    expect(deps.log.warn).toHaveBeenCalledWith(
      {
        code: "K7MPQ2",
        version: 2,
        action: "open",
        result: "ok",
        totalMs: SLOW_MS,
        queuedMs: 0,
        saveMs: SLOW_MS,
        broadcastMs: 0,
      },
      "slow draft step",
    );
  });

  test("a step under the threshold isn't logged", async () => {
    const { room, store, time, deps } = setup(undefined, { slowStepMs: SLOW_MS });
    store.hold = true;
    const ack = room.act({ type: "open", playerId: ANA, amount: 2 });
    await flush();
    time.advance(SLOW_MS - 1);
    store.release();
    await ack;
    expect(deps.log.warn).not.toHaveBeenCalled();
  });

  test("time spent behind an earlier step counts as queued, and a refusal has no save", async () => {
    const { room, store, time, deps } = setup(undefined, { slowStepMs: SLOW_MS });
    store.hold = true;
    const first = room.act({ type: "open", playerId: ANA, amount: 2 });
    const second = room.act({ type: "open", playerId: BEN, amount: 3 });
    await flush();
    time.advance(SLOW_MS);
    store.release();
    await first;
    expect(await second).toEqual({ ok: false, code: "not_opener" });

    expect(deps.log.warn).toHaveBeenCalledTimes(2);
    expect(deps.log.warn).toHaveBeenLastCalledWith(
      {
        code: "K7MPQ2",
        version: 2,
        action: "open",
        result: "not_opener",
        totalMs: SLOW_MS,
        queuedMs: SLOW_MS,
      },
      "slow draft step",
    );
  });

  test("a failed save is logged with how long it took", async () => {
    const { room, store, time, deps } = setup(undefined, { slowStepMs: SLOW_MS });
    store.hold = true;
    store.fail = true;
    const ack = room.act({ type: "open", playerId: ANA, amount: 2 });
    await flush();
    time.now = T0 + SLOW_MS;
    store.release();
    expect(await ack).toEqual({ ok: false, code: "server_error" });

    expect(deps.log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ version: 1, result: "server_error", saveMs: SLOW_MS }),
      "slow draft step",
    );
    expect(vi.mocked(deps.log.warn).mock.calls[0]![0]).not.toHaveProperty("broadcastMs");
  });
});
