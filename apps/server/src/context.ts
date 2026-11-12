import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import type { GuestTokens } from "./auth/guest-token.ts";
import type { Config } from "./config.ts";
import type { Pool } from "./db/pool.ts";

/** A per-route rate limit, for a route's `config.rateLimit`. */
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
  /** A preHandler that requires a valid guest token and sets `request.playerId`. */
  auth: preHandlerAsyncHookHandler;
  rateLimit: {
    perIp(max: number, timeWindow: string): RouteRateLimit;
    /** Per player. Only on routes that run `auth` first. */
    perPlayer(max: number, timeWindow: string): RouteRateLimit;
  };
}
