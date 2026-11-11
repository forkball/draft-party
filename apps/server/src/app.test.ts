import { afterEach, expect, test } from "vitest";
import { buildApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const app = buildApp(loadConfig({ NODE_ENV: "test", LOG_LEVEL: "silent" }));
afterEach(() => app.close());

test("GET /health returns ok", async () => {
  const response = await app.inject({ method: "GET", url: "/health" });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok" });
});
