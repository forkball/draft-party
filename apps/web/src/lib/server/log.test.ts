import { afterEach, expect, test, vi } from "vitest";
import { ApiError } from "#lib/api/client.ts";
import { logError, serializeError } from "./log.ts";

afterEach(() => vi.restoreAllMocks());

test("logs one JSON line, with the error and its cause", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const cause = new TypeError("fetch failed");
  logError("API unreachable", { requestId: "web-ab12cd34", err: new Error("boom", { cause }) });

  expect(error).toHaveBeenCalledOnce();
  const line = error.mock.calls[0]![0] as string;
  expect(line).not.toContain("\n");
  expect(JSON.parse(line)).toMatchObject({
    level: "error",
    msg: "API unreachable",
    requestId: "web-ab12cd34",
    err: { name: "Error", message: "boom", cause: { name: "TypeError", message: "fetch failed" } },
  });
});

test("keeps an ApiError's status and code", () => {
  expect(serializeError(new ApiError(502, "http_502", "GET /x failed"))).toMatchObject({
    name: "ApiError",
    status: 502,
    code: "http_502",
  });
});

test("still logs a line when a field won't serialize", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  logError("odd", { cycle });
  expect(JSON.parse(error.mock.calls[0]![0] as string)).toEqual({
    level: "error",
    msg: "odd",
    unserializable: true,
  });
});
