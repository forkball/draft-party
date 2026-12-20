import { afterAll, beforeAll } from "vitest";
import { buildApp } from "../http/app.ts";
import type { Services } from "../services.ts";
import { testCatalog } from "./catalog.ts";
import type { TestDatabase } from "./database.ts";
import { createTestServices } from "./services.ts";
import { listen } from "./socket.ts";

export interface TestRoomServer {
  app: ReturnType<typeof buildApp>;
  /** Built by hand rather than with `buildTestApp`, to look at the live rooms. */
  services: Services;
  url: string;
}

/**
 * The API and its room server on `db`, listening, for the tests in this block. Its fields are
 * set once the block's tests start.
 */
export function useRoomServer(db: TestDatabase): TestRoomServer {
  const server = {} as TestRoomServer;
  beforeAll(async () => {
    server.services = createTestServices(db.url, {}, { catalog: testCatalog() });
    server.app = buildApp(server.services);
    server.app.addHook("onClose", () => server.services.close());
    server.url = await listen(server.app);
  });
  afterAll(() => server.app.close());
  return server;
}
