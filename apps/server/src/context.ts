import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import type { GuestTokens } from "./auth/guest-token.ts";
import type { Config } from "./config.ts";
import type { Pool } from "./db/pool.ts";
import type { RoomService } from "./rooms/service.ts";

/** Options for a rate limit: a route's `config.rateLimit`, or `app.rateLimit(…)` as a preHandler. */
export interface RouteRateLimit {
  max: number;
  timeWindow: string;
  keyGenerator: (request: FastifyRequest) => string;
}

/** What route plugins need from the app, passed in instead of read from globals. */
export interface AppContext {
  config: Config;
  db: Pool;
  tokens: GuestTokens;
  rooms: RoomService;
  /** A preHandler that requires a valid guest token and sets `request.guest`. */
  auth: preHandlerAsyncHookHandler;
  /** Like `auth`, but lets requests without a token through, with `request.playerId` null. */
  optionalAuth: preHandlerAsyncHookHandler;
  rateLimit: {
    perIp(max: number, timeWindow: string): RouteRateLimit;
    /** Per player. Only after `auth`. */
    perPlayer(max: number, timeWindow: string): RouteRateLimit;
    /**
     * A preHandler enforcing several limits at once (a route's `config.rateLimit`
     * only takes one). Replies 429 when any is exceeded.
     */
    all(...limits: RouteRateLimit[]): preHandlerAsyncHookHandler;
  };
}
