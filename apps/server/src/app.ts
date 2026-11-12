import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import { authenticate, authenticateOptional } from "./auth/authenticate.ts";
import { createGuestTokens } from "./auth/guest-token.ts";
import type { Config } from "./config.ts";
import type { AppContext } from "./context.ts";
import { createPool, type Pool } from "./db/pool.ts";
import { clientIp } from "./http/client-ip.ts";
import { errorBody, sendError } from "./http/errors.ts";
import { createOriginCheck } from "./http/origins.ts";
import { RoomEvents } from "./rooms/events.ts";
import { createRoomService } from "./rooms/service.ts";
import { guestRoutes } from "./routes/guests.ts";
import { roomRoutes } from "./routes/rooms.ts";

declare module "fastify" {
  interface FastifyInstance {
    /** The database connection pool, closed when the app closes. */
    db: Pool;
    /** Notifications about rooms: `roomChanged` after joins, leaves and settings changes. */
    roomEvents: RoomEvents;
  }
}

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
 * Creates the Fastify app without listening, so tests can use `app.inject()`.
 * Code that must run on shutdown (saving rooms, closing the database pool)
 * registers an `onClose` hook; `app.close()` runs them.
 */
export function buildApp(config: Config, options: BuildAppOptions = {}): FastifyInstance {
  const behindFly = config.nodeEnv === "production";
  const app = Fastify({
    logger: loggerOptions(config, options),
    // Fly's proxy sets X-Forwarded-For and Fly-Client-IP.
    trustProxy: behindFly,
  });

  // The pool connects lazily, so the app starts even while the database is down.
  app.decorate("db", createPool(config.databaseUrl));
  app.addHook("onClose", () => app.db.end());
  app.decorateRequest("playerId", null);
  app.decorate("roomEvents", new RoomEvents());

  const tokens = createGuestTokens(config.guestTokenSecret);
  const ctx: AppContext = {
    config,
    db: app.db,
    tokens,
    rooms: createRoomService({ db: app.db, events: app.roomEvents }),
    auth: authenticate(tokens),
    optionalAuth: authenticateOptional(tokens),
    rateLimit: {
      perIp: (max, timeWindow) => ({
        max,
        timeWindow,
        keyGenerator: (request) => `ip:${clientIp(request, behindFly)}`,
      }),
      perPlayer: (max, timeWindow) => ({
        max,
        timeWindow,
        keyGenerator: (request) =>
          request.playerId ? `player:${request.playerId}` : `ip:${clientIp(request, behindFly)}`,
      }),
      all: (...limits) => {
        // Created lazily: the rate-limit plugin adds createRateLimit once it has loaded.
        let limiters: ReturnType<FastifyInstance["createRateLimit"]>[] | undefined;
        return async (request, reply) => {
          limiters ??= limits.map((limit) => app.createRateLimit(limit));
          for (const limiter of limiters) {
            const result = await limiter(request);
            if (!result.isAllowed && result.isExceeded) {
              reply.header("retry-after", result.ttlInSeconds);
              return sendError(reply, "rate_limited", "Too many requests. Try again shortly.");
            }
          }
        };
      },
    },
  };

  // Auth is a bearer header, not cookies, so no credentials mode.
  const isAllowedOrigin = createOriginCheck(config);
  app.register(cors, {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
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
      await app.db.query("select 1");
      return { status: "ok" };
    } catch (error) {
      request.log.error(error, "database unreachable");
      return reply.code(503).send({ status: "unavailable" });
    }
  });

  app.register(guestRoutes, ctx);
  app.register(roomRoutes, ctx);

  return app;
}
