import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import type { Config } from "../config.ts";
import type { Services } from "../services.ts";
import { authenticate, authenticateOptional } from "./auth.ts";
import { errorBody, sendError } from "./errors.ts";
import { createRateLimits } from "./rate-limit.ts";
import type { RouteDeps } from "./route-deps.ts";
import { guestRoutes } from "./routes/guests.ts";
import { roomRoutes } from "./routes/rooms.ts";

const LEVEL_ORDER = ["trace", "debug", "info", "warn", "error", "fatal", "silent"] as const;

/** The quieter of two log levels, so a route can raise LOG_LEVEL but never lower it. */
function atLeast(level: Config["logLevel"], configured: Config["logLevel"]): Config["logLevel"] {
  return LEVEL_ORDER.indexOf(level) > LEVEL_ORDER.indexOf(configured) ? level : configured;
}

export interface BuildAppOptions {
  /** Where logs go instead of stdout (tests). */
  logStream?: { write(line: string): void };
}

function loggerOptions(
  config: Config,
  { logStream }: BuildAppOptions,
): FastifyServerOptions["logger"] {
  // Guest tokens are bearer credentials: never log them.
  const redact = ["req.headers.authorization"];
  if (logStream) return { level: config.logLevel, redact, stream: logStream };
  if (config.nodeEnv === "development") {
    return {
      level: config.logLevel,
      redact,
      transport: {
        target: "pino-pretty",
        options: { translateTime: "HH:MM:ss.l", ignore: "pid,hostname" },
      },
    };
  }
  // Production and tests: one JSON object per line.
  return { level: config.logLevel, redact };
}

/**
 * Creates the HTTP API on top of `services`, without listening, so tests can
 * use `app.inject()`. The app doesn't own the services: closing it stops HTTP
 * only, and whoever created the services closes them afterwards.
 */
export function buildApp(services: Services, options: BuildAppOptions = {}): FastifyInstance {
  const { config } = services;
  const behindFly = config.nodeEnv === "production";
  const app = Fastify({
    logger: loggerOptions(config, options),
    // Fly's proxy sets X-Forwarded-For and Fly-Client-IP.
    trustProxy: behindFly,
  });
  app.decorateRequest("playerId", null);

  const deps: RouteDeps = {
    services,
    auth: authenticate(services.tokens),
    optionalAuth: authenticateOptional(services.tokens),
    rateLimit: createRateLimits(app, behindFly),
  };

  // Auth is a bearer header, not cookies, so no credentials mode.
  app.register(cors, {
    origin: (origin, callback) => callback(null, services.isAllowedOrigin(origin)),
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
    maxAge: 600,
  });
  // Limits are set per route. In memory, which is fine with exactly one machine.
  app.register(rateLimit, { global: false });

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error.validation) {
      return sendError(reply, "validation_failed", error.message);
    }
    if (error.statusCode === 429) {
      return sendError(reply, "rate_limited", "Too many requests. Try again shortly.");
    }
    if (error.statusCode && error.statusCode < 500) {
      // Malformed JSON, a wrong content type, a body that's too large…
      return reply.code(error.statusCode).send(errorBody("bad_request", error.message));
    }
    request.log.error(error);
    return sendError(reply, "internal_error", "Something went wrong");
  });
  app.setNotFoundHandler((request, reply) =>
    sendError(reply, "not_found", `No route for ${request.method} ${request.url}`),
  );

  // Fly calls this every 15s, so its per-request info logs would bury everything else.
  app.get("/health", { logLevel: atLeast("warn", config.logLevel) }, async (request, reply) => {
    try {
      await services.db.query("select 1");
      return { status: "ok" };
    } catch (error) {
      request.log.error(error, "database unreachable");
      return reply.code(503).send({ status: "unavailable" });
    }
  });

  app.register(guestRoutes, deps);
  app.register(roomRoutes, deps);

  return app;
}
