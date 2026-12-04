import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { randomUUID } from "node:crypto";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import { REQUEST_ID_PATTERN } from "@draft/api";
import type { Config } from "../config.ts";
import type { Services } from "../services.ts";
import { createRoomServer } from "../socket/server.ts";
import { authenticate, authenticateOptional } from "./auth.ts";
import { errorBody, HttpError, sendError } from "./errors.ts";
import { createRateLimits } from "./rate-limit.ts";
import type { RouteDeps } from "./route-deps.ts";
import { accountRoutes } from "./routes/accounts.ts";
import { adminRoutes } from "./routes/admin.ts";
import { artistRoutes } from "./routes/artists.ts";
import { clientErrorRoutes } from "./routes/client-errors.ts";
import { guestRoutes } from "./routes/guests.ts";
import { healthRoutes } from "./routes/health.ts";
import { roomRoutes } from "./routes/rooms.ts";
import { votingRoutes } from "./routes/voting.ts";

const REQUEST_ID_HEADER = "x-request-id";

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
 * use `app.inject()`. Routes are plugins in `routes/`. The room server
 * (Socket.IO) shares the HTTP server, and closing the app disconnects its
 * sockets. The app doesn't own the services: closing it stops HTTP and the
 * sockets only, and whoever created the services closes them afterwards.
 */
export function buildApp(services: Services, options: BuildAppOptions = {}): FastifyInstance {
  const { config } = services;
  const behindFly = config.nodeEnv === "production";
  const app = Fastify({
    logger: loggerOptions(config, options),
    // Fly's proxy sets X-Forwarded-For and Fly-Client-IP.
    trustProxy: behindFly,
    // The web server sends the id it logs its own API calls with, so one id finds a request
    // in both apps' logs. Anything else gets a fresh one: the header is the caller's to set.
    requestIdHeader: false,
    // The web app's name for it, so one search finds a request in both apps' logs.
    requestIdLogLabel: "requestId",
    genReqId: (request) => {
      const sent = request.headers[REQUEST_ID_HEADER];
      return typeof sent === "string" && REQUEST_ID_PATTERN.test(sent) ? sent : randomUUID();
    },
  });
  // Echoed back, so a caller that didn't send one can still log the API's.
  app.addHook("onRequest", (request, reply, done) => {
    reply.header(REQUEST_ID_HEADER, request.id);
    done();
  });
  app.decorateRequest("playerId", null);
  app.decorateRequest("signedIn", false);
  app.decorateRequest("signedOutOf", null);

  const roomServer = createRoomServer(app.server, services, app.log);
  // Before Fastify takes traffic: `listen` and `inject` wait for it.
  app.addHook("onReady", () => roomServer.recover());
  // Before Fastify closes the HTTP server, which waits for open connections.
  app.addHook("preClose", () => roomServer.close());

  // The pool's own listener only stops a dropped idle connection from crashing
  // the process. Log it here, where the logger is, so dropped connections show up.
  const onPoolError = (error: Error) =>
    app.log.warn({ err: error }, "an idle database connection was lost");
  services.db.on("error", onPoolError);
  app.addHook("onClose", async () => {
    services.db.off("error", onPoolError);
  });

  const deps: RouteDeps = {
    services,
    isRecovered: () => roomServer.recovered,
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

  app.setErrorHandler<FastifyError | HttpError>((error, request, reply) => {
    if (error instanceof HttpError) return sendError(reply, error.code, error.message);
    if (error.validation) {
      return sendError(reply, "validation_failed", error.message);
    }
    if (error.statusCode === 429) {
      return sendError(reply, "rate_limited");
    }
    if (error.statusCode && error.statusCode < 500) {
      // Malformed JSON, a wrong content type, a body that's too large…
      return reply.code(error.statusCode).send(errorBody("bad_request", error.message));
    }
    request.log.error(error);
    return sendError(reply, "internal_error");
  });
  app.setNotFoundHandler((request, reply) =>
    sendError(reply, "not_found", `No route for ${request.method} ${request.url}`),
  );

  app.register(healthRoutes, deps);
  app.register(guestRoutes, deps);
  app.register(accountRoutes, deps);
  app.register(adminRoutes, deps);
  app.register(roomRoutes, deps);
  app.register(artistRoutes, deps);
  app.register(votingRoutes, deps);
  app.register(clientErrorRoutes, deps);

  return app;
}
