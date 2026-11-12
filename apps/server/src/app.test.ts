import { afterAll, expect, test } from "vitest";
import { buildTestApp, UNREACHABLE_DATABASE_URL } from "./test/app.ts";
import { describeWithDatabase, useTestDatabase } from "./test/database.ts";

describeWithDatabase("with a database", () => {
  const db = useTestDatabase({ migrated: false });

  test("GET /health returns ok", async () => {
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
