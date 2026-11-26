import { createSigner, createDecoder } from "fast-jwt";
import { describe, expect, test } from "vitest";
import { ACCOUNT_TOKEN_TTL_MS, createGuestTokens, GUEST_TOKEN_TTL_MS } from "./guest-token.ts";

const SECRET = "a".repeat(32);
const OTHER_SECRET = "b".repeat(32);
const NOW = Date.UTC(2026, 10, 12);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const tokens = createGuestTokens(SECRET, () => NOW);

/** Signs an arbitrary payload, to build tokens the API would never issue. */
function sign(payload: Record<string, unknown>, { key = SECRET, algorithm = "HS256" } = {}) {
  return createSigner({
    key,
    algorithm: algorithm as "HS256",
    expiresIn: 60_000,
    clockTimestamp: NOW,
  })(payload);
}

describe("createGuestTokens", () => {
  test("issues a token whose sub is a UUIDv7 and which expires in a year", () => {
    const { token, playerId } = tokens.issue();
    expect(playerId).toMatch(UUID);

    const claims = createDecoder()(token) as Record<string, unknown>;
    expect(claims).toEqual({
      sub: playerId,
      typ: "guest",
      iat: NOW / 1000,
      exp: (NOW + GUEST_TOKEN_TTL_MS) / 1000,
    });
  });

  test("gives every guest a new ID", () => {
    expect(tokens.issue().playerId).not.toBe(tokens.issue().playerId);
  });

  test("verifies its own tokens", () => {
    const { token, playerId } = tokens.issue();
    expect(tokens.verify(token)).toEqual({ playerId, signedIn: false, signedOutOf: null });
  });

  test("a guest made on signing out remembers the account's player, signed into the token", () => {
    const account = tokens.issue().playerId;
    const { token, playerId } = tokens.issue(account);
    expect((createDecoder()(token) as Record<string, unknown>).out).toBe(account);
    expect(tokens.verify(token)).toEqual({ playerId, signedIn: false, signedOutOf: account });
  });

  test("ignores a signed-out-of player on an account token, or one that isn't a UUID", () => {
    expect(tokens.verify(sign({ sub: playerId, typ: "user", out: playerId }))?.signedOutOf).toBe(
      null,
    );
    expect(tokens.verify(sign({ sub: playerId, typ: "guest", out: "ana" }))?.signedOutOf).toBe(
      null,
    );
  });

  test("issues account tokens that expire in 90 days and verify as signed in", () => {
    const playerId = tokens.issue().playerId;
    const token = tokens.issueForAccount(playerId);

    expect(createDecoder()(token)).toEqual({
      sub: playerId,
      typ: "user",
      iat: NOW / 1000,
      exp: (NOW + ACCOUNT_TOKEN_TTL_MS) / 1000,
    });
    expect(tokens.verify(token)).toEqual({ playerId, signedIn: true, signedOutOf: null });
    const later = (ms: number) => createGuestTokens(SECRET, () => NOW + ms);
    expect(later(ACCOUNT_TOKEN_TTL_MS + 1000).verify(token)).toBeNull();
  });

  const playerId = "0194c2a4-6a3e-7cc1-9f3a-0123456789ab";
  const valid = tokens.issue().token;
  const [header, payload, signature] = valid.split(".");
  // Change the first character, whose six bits all count. The last one has two
  // spare bits that decoding drops, so changing only those leaves a valid token.
  const tamperedSignature = `${signature![0] === "A" ? "B" : "A"}${signature!.slice(1)}`;

  test.each([
    { name: "an empty string", token: "" },
    { name: "garbage", token: "not-a-jwt" },
    { name: "a tampered payload", token: `${header}.${btoa('{"sub":"x"}')}.${signature}` },
    { name: "a tampered signature", token: `${header}.${payload}.${tamperedSignature}` },
    { name: "an unsigned token", token: `${btoa('{"alg":"none"}')}.${payload}.` },
    {
      name: "a token signed with another key",
      token: sign({ sub: playerId, typ: "guest" }, { key: OTHER_SECRET }),
    },
    {
      name: "a token signed with HS512",
      token: sign({ sub: playerId, typ: "guest" }, { algorithm: "HS512" }),
    },
    { name: "a token without typ", token: sign({ sub: playerId }) },
    { name: "a token of another type", token: sign({ sub: playerId, typ: "admin" }) },
    { name: "a token whose sub isn't a UUID", token: sign({ sub: "ana", typ: "guest" }) },
    { name: "a token without sub", token: sign({ typ: "guest" }) },
  ])("rejects $name", ({ token }) => {
    expect(tokens.verify(token)).toBeNull();
  });

  test("rejects a token once it has expired", () => {
    const { token } = tokens.issue();
    const later = (ms: number) => createGuestTokens(SECRET, () => NOW + ms);
    expect(later(GUEST_TOKEN_TTL_MS - 1000).verify(token)).not.toBeNull();
    expect(later(GUEST_TOKEN_TTL_MS + 1000).verify(token)).toBeNull();
  });
});
