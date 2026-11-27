import { DRAFT_ACTION_ERROR_CODES } from "@draft/api";
import { expect, test } from "vitest";
import { codeMessage } from "#lib/errors.ts";
import { actionFailureMessage, BID_REASONS } from "./messages.ts";

test.each([...DRAFT_ACTION_ERROR_CODES, "no_response" as const])(
  "a draft action refused with %s has a readable message",
  (code) => {
    const message = actionFailureMessage(code);
    expect(message).not.toMatch(/_/); // never the raw code
    expect(message).toMatch(/^[A-Z].*\.$/);
  },
);

test("a refused bid that was fine when sent says someone got there first", () => {
  expect(actionFailureMessage("too_low")).not.toBe(BID_REASONS.too_low);
  expect(actionFailureMessage("over_budget")).toBe(BID_REASONS.over_budget);
});

test("the socket's own codes read the same as anywhere else", () => {
  expect(actionFailureMessage("room_not_found")).toBe(codeMessage("room_not_found"));
});
