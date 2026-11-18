import { expect, test } from "vitest";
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
