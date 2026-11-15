import type { FastifyInstance } from "fastify";
import type { Config } from "../../config.ts";
import type { RouteDeps } from "../route-deps.ts";

const LEVEL_ORDER = ["trace", "debug", "info", "warn", "error", "fatal", "silent"] as const;

/** The quieter of two log levels, so a route can raise LOG_LEVEL but never lower it. */
function atLeast(level: Config["logLevel"], configured: Config["logLevel"]): Config["logLevel"] {
  return LEVEL_ORDER.indexOf(level) > LEVEL_ORDER.indexOf(configured) ? level : configured;
}

/** GET /health: Fly's health check. Up means the process answers and the database does too. */
export async function healthRoutes(app: FastifyInstance, { services }: RouteDeps) {
  const { config, db } = services;

  // Fly calls this every 15s, so its per-request info logs would bury everything else.
  app.get("/health", { logLevel: atLeast("warn", config.logLevel) }, async (request, reply) => {
    try {
      await db.query("select 1");
      return { status: "ok" };
    } catch (error) {
      request.log.error(error, "database unreachable");
      return reply.code(503).send({ status: "unavailable" });
    }
  });
}
