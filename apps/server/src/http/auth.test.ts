import Fastify from "fastify";
import { afterAll, expect, test } from "vitest";
import { createGuestTokens } from "../auth/guest-token.ts";
import { authenticate } from "./auth.ts";

const tokens = createGuestTokens("x".repeat(32));
const app = Fastify();
app.decorateRequest("playerId", null);
app.decorateRequest("signedIn", false);
app.get("/private", { preHandler: authenticate(tokens) }, async (request) => ({
  playerId: request.playerId,
}));
afterAll(() => app.close());

const { token, playerId } = tokens.issue();

test.each([
  { authorization: `Bearer ${token}`, status: 200 },
  { authorization: `bearer ${token}`, status: 200 },
  { authorization: undefined, status: 401 },
  { authorization: "", status: 401 },
  { authorization: token, status: 401 },
  { authorization: `Basic ${token}`, status: 401 },
  { authorization: "Bearer ", status: 401 },
  { authorization: `Bearer ${token}x`, status: 401 },
])("authorization $authorization → $status", async ({ authorization, status }) => {
  const response = await app.inject({
    url: "/private",
    headers: authorization === undefined ? {} : { authorization },
  });
  expect(response.statusCode).toBe(status);
  expect(response.json()).toEqual(
    status === 200
      ? { playerId }
      : { error: { code: "unauthorized", message: "A valid guest token is required" } },
  );
});
