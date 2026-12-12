import { describe, expect, test, vi } from "vitest";
import { MUSICBRAINZ_GAP_MS, parseMusicBrainzGap, spaced } from "../src/spaced.ts";

const busy = () => new Response("busy", { status: 503 });

describe("spaced", () => {
  test("tries a request the service turns away again, until it gets through", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const response = await spaced(1, { fetchFn })("https://musicbrainz.org/ws/2/artist");
    expect(await response.json()).toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test("gives up after its retries, with the refusal as the answer", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => busy());
    const response = await spaced(1, { fetchFn, retries: 2 })(
      "https://musicbrainz.org/ws/2/artist",
    );
    expect(response.status).toBe(503);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test("spaces requests apart, however many callers share it", async () => {
    const at: number[] = [];
    const fetchFn = vi.fn<typeof fetch>(async () => {
      at.push(Date.now());
      return Response.json({});
    });
    const request = spaced(50, { fetchFn });
    await Promise.all([request("a:"), request("b:"), request("c:")]);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(45);
    expect(at[2]! - at[1]!).toBeGreaterThanOrEqual(45);
  });

  test("gives each attempt its own timeout, not the caller's, which counts the wait for a turn", async () => {
    const callerSignal = AbortSignal.timeout(60_000);
    const signals: (AbortSignal | null | undefined)[] = [];
    const fetchFn = vi.fn<typeof fetch>(async (_input, init) => {
      signals.push(init?.signal);
      return Response.json({});
    });
    await spaced(1, { fetchFn })("a:", { signal: callerSignal, headers: { Accept: "x" } });
    expect(signals[0]).toBeInstanceOf(AbortSignal);
    expect(signals[0]).not.toBe(callerSignal);
    expect(fetchFn.mock.calls[0]![1]).toMatchObject({ headers: { Accept: "x" } });
  });
});

describe("parseMusicBrainzGap", () => {
  test("defaults when unset", () => {
    expect(parseMusicBrainzGap(undefined)).toBe(MUSICBRAINZ_GAP_MS);
    expect(parseMusicBrainzGap("")).toBe(MUSICBRAINZ_GAP_MS);
  });

  test("takes whole milliseconds of at least a second", () => {
    expect(parseMusicBrainzGap("1500")).toBe(1500);
    expect(() => parseMusicBrainzGap("999")).toThrow(/at least 1000/);
    expect(() => parseMusicBrainzGap("1.5")).toThrow(/whole milliseconds/);
  });
});
