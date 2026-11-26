import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import type { GuestTokens, Identity } from "../auth/guest-token.ts";
import { sendError } from "./errors.ts";

declare module "fastify" {
  interface FastifyRequest {
    /** The caller's player ID. Set by `authenticate`, so only on routes that use it. */
    playerId: string | null;
    /** Whether the caller signed in with their email, rather than being a guest. */
    signedIn: boolean;
    /** For a guest made when an account signed out: that account's player. */
    signedOutOf: string | null;
  }
}

/** Reads who's calling from `Authorization: Bearer <token>`, or null if there's no valid token. */
export function identityFromRequest(request: FastifyRequest, tokens: GuestTokens): Identity | null {
  const header = request.headers.authorization;
  const match = header ? /^Bearer (\S+)$/i.exec(header) : null;
  return match?.[1] ? tokens.verify(match[1]) : null;
}

/** A preHandler that sets `request.playerId`, or replies 401 for a missing or invalid token. */
export function authenticate(tokens: GuestTokens): preHandlerAsyncHookHandler {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    const identity = identityFromRequest(request, tokens);
    request.playerId = identity?.playerId ?? null;
    request.signedIn = identity?.signedIn ?? false;
    request.signedOutOf = identity?.signedOutOf ?? null;
    if (!request.playerId) {
      return sendError(reply, "unauthorized", "A valid guest token is required");
    }
  };
}

/**
 * Like `authenticate`, but a request without an Authorization header is let
 * through as anonymous (`request.playerId` stays null). A token that's sent
 * must be valid, so the web app knows to replace it.
 */
export function authenticateOptional(tokens: GuestTokens): preHandlerAsyncHookHandler {
  const required = authenticate(tokens);
  return async function (request: FastifyRequest, reply: FastifyReply) {
    if (request.headers.authorization === undefined) return;
    return required.call(this, request, reply);
  };
}

/**
 * The player on a route that uses `authenticate`. Throws (a 500) if the route
 * forgot it, rather than acting for nobody.
 */
export function requirePlayer(request: FastifyRequest): string {
  if (!request.playerId) {
    throw new Error(`${request.routeOptions.url} has no authenticate preHandler`);
  }
  return request.playerId;
}
