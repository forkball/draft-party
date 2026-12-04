import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildTestApp } from "../../test/http.ts";
import { UNREACHABLE_DATABASE_URL } from "../../test/services.ts";

const report = {
  id: "ab12cd34",
  kind: "navigation",
  time: "2026-12-04T17:45:00.000Z",
  path: "/vote/ABCDEF",
  version: "1796411854642",
  status: 500,
  name: "TypeError",
  message: "Cannot read properties of null (reading 'length')",
  stack: "at resultsDescription (src/lib/results/meta.ts:14:6)\nat eval (ResultsMeta.svelte:23:46)",
  userAgent: "Mozilla/5.0 (Linux; Android 14)",
};

describe("POST /api/client-errors", () => {
  // No database: the route doesn't touch it.
  let app: FastifyInstance;
  let lines: string[];
  beforeEach(() => {
    lines = [];
    app = buildTestApp(
      UNREACHABLE_DATABASE_URL,
      { LOG_LEVEL: "warn" },
      { logStream: { write: (line) => lines.push(line) } },
    );
  });
  afterEach(() => app.close());

  const send = (body: unknown, remoteAddress = "10.9.0.1") =>
    app.inject({
      method: "POST",
      url: "/api/client-errors",
      payload: body as object,
      remoteAddress,
    });
  const logged = () =>
    lines.map((line) => JSON.parse(line) as { level: number; msg: string; report?: unknown });

  test("logs the report as a warning, under its id", async () => {
    const response = await send(report);
    expect(response.statusCode).toBe(204);
    expect(logged()).toContainEqual(
      expect.objectContaining({ level: 40, msg: "browser error reported", report }),
    );
  });

  test("refuses what isn't a report, without logging it as one", async () => {
    for (const body of [
      {},
      { ...report, id: "has spaces" },
      { ...report, message: 'fake\n{"msg":"line"}' },
      { ...report, extra: "field" },
      { ...report, stack: "x".repeat(3001) },
    ]) {
      expect((await send(body)).json().error.code).toBe("validation_failed");
    }
    expect(logged().filter((entry) => entry.msg === "browser error reported")).toEqual([]);
  });

  test("takes at most 10 a minute from one IP", async () => {
    for (let i = 0; i < 10; i++) expect((await send(report, "10.9.0.2")).statusCode).toBe(204);
    expect((await send(report, "10.9.0.2")).statusCode).toBe(429);
    expect((await send(report, "10.9.0.3")).statusCode).toBe(204);
  });
});
