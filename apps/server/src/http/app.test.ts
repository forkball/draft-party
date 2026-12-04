import { afterAll, describe, expect, test } from "vitest";
import { createTestServices, UNREACHABLE_DATABASE_URL } from "../test/services.ts";
import { buildApp } from "./app.ts";

test("a lost idle database connection is logged as a warning, not swallowed", async () => {
  const lines: string[] = [];
  const services = createTestServices(UNREACHABLE_DATABASE_URL, { LOG_LEVEL: "info" });
  const app = buildApp(services, { logStream: { write: (line) => lines.push(line) } });
  try {
    services.db.emit("error", new Error("terminating connection due to administrator command"));

    const entries = lines.map((line) => JSON.parse(line) as { level: number; msg: string });
    expect(entries).toContainEqual(
      expect.objectContaining({ level: 40, msg: "an idle database connection was lost" }),
    );
  } finally {
    await app.close();
    await services.close();
  }
  // Closing the app removes its listener; the pool's own one stays.
  expect(services.db.listenerCount("error")).toBe(1);
});

describe("request ids", () => {
  const services = createTestServices(UNREACHABLE_DATABASE_URL);
  const app = buildApp(services);
  afterAll(async () => {
    await app.close();
    await services.close();
  });
  // A route that needs no database.
  const get = (headers: Record<string, string> = {}) =>
    app.inject({ method: "GET", url: "/nowhere", headers });

  test("keeps the caller's id, so both apps' logs share it, and sends it back", async () => {
    const response = await get({ "x-request-id": "web-ab12cd34" });
    expect(response.headers["x-request-id"]).toBe("web-ab12cd34");
  });

  test("makes its own when there's none, or one that isn't plain", async () => {
    for (const headers of <Record<string, string>[]>[
      {},
      { "x-request-id": "a b\nfake log line" },
      { "x-request-id": "x" },
    ]) {
      expect((await get(headers)).headers["x-request-id"]).toMatch(/^[\da-f-]{36}$/);
    }
  });
});
