import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import type { Config } from "./config.ts";
import { createPool, type Pool } from "./db/pool.ts";

declare module "fastify" {
  interface FastifyInstance {
    /** The database connection pool, closed when the app closes. */
    db: Pool;
  }
}

function loggerOptions(config: Config): FastifyServerOptions["logger"] {
  if (config.nodeEnv === "development") {
    return {
      level: config.logLevel,
      transport: {
        target: "pino-pretty",
        options: { translateTime: "HH:MM:ss.l", ignore: "pid,hostname" },
      },
    };
  }
  // Production and tests: one JSON object per line.
  return { level: config.logLevel };
}

/**
 * Creates the Fastify app without listening, so tests can use `app.inject()`.
 * Code that must run on shutdown (saving rooms, closing the database pool)
 * registers an `onClose` hook; `app.close()` runs them.
 */
export function buildApp(config: Config): FastifyInstance {
  const app = Fastify({ logger: loggerOptions(config) });

  // The pool connects lazily, so the app starts even while the database is down.
  app.decorate("db", createPool(config.databaseUrl));
  app.addHook("onClose", () => app.db.end());

  // Fly calls this every 15s, so its per-request info logs would bury everything else.
  app.get("/health", { logLevel: "warn" }, async (request, reply) => {
    try {
      await app.db.query("select 1");
      return { status: "ok" };
    } catch (error) {
      request.log.error(error, "database unreachable");
      return reply.code(503).send({ status: "unavailable" });
    }
  });

  return app;
}
