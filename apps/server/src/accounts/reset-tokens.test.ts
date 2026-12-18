import { expect, test } from "vitest";
import { hashResetToken, newResetToken, RESET_TOKEN_PATTERN } from "./reset-tokens.ts";

test("a new token is unguessable, has the shape links are checked against, and is stored only hashed", () => {
  const { token, hash } = newResetToken();
  expect(token).toMatch(RESET_TOKEN_PATTERN);
  expect(hash).toBe(hashResetToken(token));
  expect(hash).not.toContain(token);
  expect(newResetToken().token).not.toBe(token);
});
