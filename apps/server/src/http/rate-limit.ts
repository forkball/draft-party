import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { clientIp } from "./client-ip.ts";
import { sendError } from "./errors.ts";

/** Options for a rate limit: a route's `config.rateLimit`, or one of `all(…)`'s limits. */
export interface RouteRateLimit {
  max: number;
  timeWindow: string;
  keyGenerator: (request: FastifyRequest) => string;
}

export interface RateLimits {
  perIp(max: number, timeWindow: string): RouteRateLimit;
  /** Per player. Only after `authenticate`. */
  perPlayer(max: number, timeWindow: string): RouteRateLimit;
  /**
   * Per account being signed in to: the body's `login`, ignoring case, so
   * guessing one account's password is slow from any number of IPs.
   */
  perLogin(max: number, timeWindow: string): RouteRateLimit;
  /**
   * A preHandler enforcing several limits at once (a route's `config.rateLimit`
   * only takes one). Replies 429 when any is exceeded.
   */
  all(...limits: RouteRateLimit[]): preHandlerAsyncHookHandler;
}

/** Builds the rate limits routes use. `app` must register `@fastify/rate-limit`. */
export function createRateLimits(app: FastifyInstance, behindFly: boolean): RateLimits {
  return {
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
    perLogin: (max, timeWindow) => ({
      max,
      timeWindow,
      keyGenerator: (request) => {
        const body = request.body as { login?: unknown } | undefined;
        const login = typeof body?.login === "string" ? body.login.trim().toLowerCase() : "";
        return `login:${login}`;
      },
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
  };
}
