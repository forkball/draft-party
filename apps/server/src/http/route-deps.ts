import type { preHandlerAsyncHookHandler } from "fastify";
import type { Services } from "../services.ts";
import type { RateLimits } from "./rate-limit.ts";

/** What route plugins are registered with: the services, plus the HTTP pieces built around them. */
export interface RouteDeps {
  services: Services;
  /** Whether the drafts running before the last restart have been picked back up. */
  isRecovered: () => boolean;
  /** A preHandler that requires a valid guest token and sets `request.playerId`. */
  auth: preHandlerAsyncHookHandler;
  /** Like `auth`, but lets requests without a token through, with `request.playerId` null. */
  optionalAuth: preHandlerAsyncHookHandler;
  rateLimit: RateLimits;
}
