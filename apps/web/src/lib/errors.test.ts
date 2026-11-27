import { ERROR_STATUS, SOCKET_ERROR_CODES, type ErrorCode } from "@draft/api";
import { expect, test } from "vitest";
import { ApiError } from "./api-client.ts";
import { RoomSocketError } from "./draft/errors.ts";
import { codeMessage, errorMessage } from "./errors.ts";

const FALLBACK = errorMessage(new Error("anything"));
const codes = Object.keys(ERROR_STATUS) as ErrorCode[];

test.each(codes)("%s has its own readable message", (code) => {
  const message = errorMessage(new ApiError(ERROR_STATUS[code], code, "raw"));
  expectReadable(message);
});

test.each(SOCKET_ERROR_CODES)("a room event refused with %s reads like the HTTP error", (code) => {
  const message = errorMessage(new RoomSocketError(code));
  expect(message).toBe(codeMessage(code));
  expect(message).toBe(errorMessage(new ApiError(ERROR_STATUS[code], code, "raw")));
});

function expectReadable(message: string) {
  expect(message).not.toBe(FALLBACK);
  expect(message).not.toMatch(/_/); // never the raw code
  expect(message).toMatch(/^[A-Z].*\.$/);
}

test("names a connection problem when the API can't be reached", () => {
  expect(errorMessage(new ApiError(0, "network_error", "raw"))).toMatch(/connection/);
});

test.each([new ApiError(502, "http_502", "raw"), new Error("boom"), "string"])(
  "falls back to a generic message for %s",
  (error) => {
    expect(errorMessage(error)).toBe(FALLBACK);
  },
);
