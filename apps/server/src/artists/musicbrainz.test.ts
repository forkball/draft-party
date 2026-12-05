import { expect, test, vi } from "vitest";
import { spaced } from "./musicbrainz.ts";

const busy = () => new Response("busy", { status: 503 });

test("tries a request MusicBrainz turns away again, until it gets through", async () => {
  const fetchFn = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(busy())
    .mockResolvedValueOnce(busy())
    .mockResolvedValueOnce(Response.json({ ok: true }));
  const response = await spaced(fetchFn, 1)("https://musicbrainz.org/ws/2/artist");
  expect(await response.json()).toEqual({ ok: true });
  expect(fetchFn).toHaveBeenCalledTimes(3);
});

test("gives up after a few tries, with the refusal as the answer", async () => {
  const fetchFn = vi.fn<typeof fetch>(async () => busy());
  const response = await spaced(fetchFn, 1)("https://musicbrainz.org/ws/2/artist");
  expect(response.status).toBe(503);
  expect(fetchFn).toHaveBeenCalledTimes(6);
});

test("spaces requests apart, however many callers share it", async () => {
  const at: number[] = [];
  const fetchFn = vi.fn<typeof fetch>(async () => {
    at.push(Date.now());
    return Response.json({});
  });
  const request = spaced(fetchFn, 50);
  await Promise.all([request("a:"), request("b:"), request("c:")]);
  expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(45);
  expect(at[2]! - at[1]!).toBeGreaterThanOrEqual(45);
});
