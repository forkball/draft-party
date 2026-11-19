import { afterAll, expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { buildTestApp } from "../../test/http.ts";
import { UNREACHABLE_DATABASE_URL } from "../../test/services.ts";

describeWithDatabase("with a database", () => {
  const db = useTestDatabase();

  test("GET /health returns ok once the drafts are recovered", async () => {
    const app = buildTestApp(db.url);
    afterAll(() => app.close());
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });
});

test("GET /health returns 503 when the database is unreachable", async () => {
  const app = buildTestApp(UNREACHABLE_DATABASE_URL);
  afterAll(() => app.close());
  const response = await app.inject({ method: "GET", url: "/health" });
  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({ status: "unavailable" });
});

test("GET /health doesn't log at info, so Fly's checks don't bury other logs", async () => {
  const lines: string[] = [];
  const app = buildTestApp(
    UNREACHABLE_DATABASE_URL,
    { LOG_LEVEL: "info" },
    { logStream: { write: (line) => lines.push(line) } },
  );
  afterAll(() => app.close());
  await app.inject({ method: "GET", url: "/api/nope" });
  await app.inject({ method: "GET", url: "/health" });

  const entries = lines.map(
    (line) => JSON.parse(line) as { req?: { url?: string }; level: number },
  );
  expect(entries.some((entry) => entry.req?.url === "/api/nope")).toBe(true);
  // Only the failure is logged (as an error), not the request itself.
  expect(entries.filter((entry) => entry.req?.url === "/health")).toEqual([]);
});
