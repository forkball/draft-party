import { Writable } from "node:stream";
import { createDecoder } from "fast-jwt";
import { afterEach, describe, expect, test } from "vitest";
import { buildTestApp } from "../../test/http.ts";
import { createGuestTokens } from "../../auth/guest-token.ts";
import { TEST_GUEST_TOKEN_SECRET, UNREACHABLE_DATABASE_URL } from "../../test/services.ts";

// None of these routes touch the database.
let app = buildTestApp(UNREACHABLE_DATABASE_URL);
afterEach(async () => {
  await app.close();
  app = buildTestApp(UNREACHABLE_DATABASE_URL);
});

async function newGuest() {
  const response = await app.inject({ method: "POST", url: "/api/guests" });
  return response.json<{ token: string; playerId: string }>();
}

describe("POST /api/guests", () => {
  test("returns a token for a new guest ID", async () => {
    const response = await app.inject({ method: "POST", url: "/api/guests" });
    expect(response.statusCode).toBe(201);
    const { token, playerId } = response.json();
    expect(playerId).toMatch(/^[0-9a-f-]{36}$/);

    const claims = createDecoder()(token) as { sub: string; exp: number };
    expect(claims.sub).toBe(playerId);
    const yearFromNow = Date.now() / 1000 + 365 * 24 * 60 * 60;
    expect(claims.exp).toBeGreaterThan(yearFromNow - 60);
    expect(claims.exp).toBeLessThanOrEqual(yearFromNow + 1);
  });

  test("with an account token, as on signing out, the guest remembers that account", async () => {
    const tokens = createGuestTokens(TEST_GUEST_TOKEN_SECRET);
    const account = tokens.issue().playerId;
    const response = await app.inject({
      method: "POST",
      url: "/api/guests",
      headers: { authorization: `Bearer ${tokens.issueForAccount(account)}` },
    });
    expect(response.statusCode).toBe(201);
    const { token, playerId } = response.json<{ token: string; playerId: string }>();
    expect(playerId).not.toBe(account);
    expect(tokens.verify(token)).toEqual({ playerId, signedIn: false, signedOutOf: account });
  });

  test("with a guest token, or a bad one, the new guest remembers nobody", async () => {
    const tokens = createGuestTokens(TEST_GUEST_TOKEN_SECRET);
    for (const sent of [tokens.issue().token, "nonsense"]) {
      const response = await app.inject({
        method: "POST",
        url: "/api/guests",
        headers: { authorization: `Bearer ${sent}` },
      });
      expect(response.statusCode).toBe(201);
      expect(tokens.verify(response.json<{ token: string }>().token)?.signedOutOf).toBeNull();
    }
  });

  test("returns 429 after 10 requests a minute from one IP", async () => {
    const post = (ip: string) =>
      app.inject({ method: "POST", url: "/api/guests", remoteAddress: ip });
    for (let i = 0; i < 10; i++) expect((await post("10.0.0.1")).statusCode).toBe(201);

    const limited = await post("10.0.0.1");
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ error: { code: "rate_limited" } });

    // Other IPs aren't affected.
    expect((await post("10.0.0.2")).statusCode).toBe(201);
  });

  test("GUEST_RATE_LIMIT sets the limit", async () => {
    await app.close();
    app = buildTestApp(UNREACHABLE_DATABASE_URL, { GUEST_RATE_LIMIT: "3" });
    const post = () =>
      app.inject({ method: "POST", url: "/api/guests", remoteAddress: "10.0.0.3" });
    for (let i = 0; i < 3; i++) expect((await post()).statusCode).toBe(201);
    expect((await post()).statusCode).toBe(429);
  });

  test("behind Fly's proxy, limits by Fly-Client-IP", async () => {
    await app.close();
    app = buildTestApp(UNREACHABLE_DATABASE_URL, { BEHIND_FLY_PROXY: "true" });
    const post = (ip: string) =>
      app.inject({ method: "POST", url: "/api/guests", headers: { "fly-client-ip": ip } });
    for (let i = 0; i < 10; i++) expect((await post("203.0.113.1")).statusCode).toBe(201);
    expect((await post("203.0.113.1")).statusCode).toBe(429);
    expect((await post("203.0.113.2")).statusCode).toBe(201);
  });

  test("production mode alone doesn't trust Fly-Client-IP", async () => {
    await app.close();
    app = buildTestApp(UNREACHABLE_DATABASE_URL, { NODE_ENV: "production" });
    // A client picking a new header value each time must not get a new limit.
    const post = (ip: string) =>
      app.inject({
        method: "POST",
        url: "/api/guests",
        remoteAddress: "10.0.0.9",
        headers: { "fly-client-ip": ip },
      });
    for (let i = 0; i < 10; i++) expect((await post(`203.0.113.${i}`)).statusCode).toBe(201);
    expect((await post("203.0.113.99")).statusCode).toBe(429);
  });
});

describe("GET /api/me", () => {
  test("returns the token's guest ID", async () => {
    const { token, playerId } = await newGuest();
    const response = await app.inject({
      url: "/api/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ playerId, account: null });
  });

  test("returns 401 without a valid token", async () => {
    const { token } = await newGuest();
    for (const authorization of [undefined, `Bearer ${token.slice(0, -1)}`]) {
      const response = await app.inject({
        url: "/api/me",
        headers: authorization ? { authorization } : {},
      });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({ error: { code: "unauthorized" } });
    }
  });

  test("returns 401 for a token signed with another secret", async () => {
    const other = buildTestApp(UNREACHABLE_DATABASE_URL, {
      GUEST_TOKEN_SECRET: "another-secret-at-least-32-characters-long",
    });
    const { token } = (await other.inject({ method: "POST", url: "/api/guests" })).json();
    await other.close();

    const response = await app.inject({
      url: "/api/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode).toBe(401);
  });
});

describe("CORS", () => {
  const PATTERN = "^https://draft-party-[a-z0-9-]+-forkballs-projects\\.vercel\\.app$";

  test.each([
    { origin: "http://localhost:5173", allowed: true },
    { origin: "https://draft-party-git-main-forkballs-projects.vercel.app", allowed: true },
    { origin: "http://localhost:3000", allowed: false },
    { origin: "https://evil.vercel.app", allowed: false },
    { origin: "https://draft-party-x-someoneelse.vercel.app", allowed: false },
  ])("a preflight from $origin is allowed: $allowed", async ({ origin, allowed }) => {
    await app.close();
    app = buildTestApp(UNREACHABLE_DATABASE_URL, { ALLOWED_ORIGIN_PATTERN: PATTERN });
    const response = await app.inject({
      method: "OPTIONS",
      url: "/api/me",
      headers: {
        origin,
        "access-control-request-method": "GET",
        "access-control-request-headers": "authorization",
      },
    });
    if (allowed) {
      expect(response.statusCode).toBe(204);
      expect(response.headers["access-control-allow-origin"]).toBe(origin);
      expect(response.headers["access-control-allow-headers"]).toMatch(/Authorization/);
      expect(response.headers["access-control-allow-methods"]).toMatch(/PATCH/);
      expect(response.headers["access-control-allow-credentials"]).toBeUndefined();
    } else {
      expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    }
  });

  test("a simple request from an allowed origin gets the header", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/guests",
      headers: { origin: "http://localhost:5173" },
    });
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });
});

test("tokens never appear in the logs", async () => {
  let logs = "";
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      logs += chunk.toString();
      callback();
    },
  });
  await app.close();
  app = buildTestApp(UNREACHABLE_DATABASE_URL, { LOG_LEVEL: "trace" }, { logStream: stream });

  const { token } = await newGuest();
  await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${token}` } });
  await app.inject({ url: "/api/me", headers: { authorization: "Bearer not-a-real-token" } });

  expect(logs).toContain("/api/me");
  expect(logs).not.toContain(token.split(".")[2]);
  expect(logs).not.toContain("not-a-real-token");
});
