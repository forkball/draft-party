import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { sendError } from "../http/errors.ts";
import type { Guest, GuestTokens } from "./guest-token.ts";

declare module "fastify" {
  interface FastifyRequest {
    /** The signed-in guest. Set by `authenticate`, so only on routes that use it. */
    guest: Guest | null;
  }
}

/** Reads the guest from `Authorization: Bearer <token>`, or null if there's no valid token. */
export function guestFromRequest(request: FastifyRequest, tokens: GuestTokens): Guest | null {
  const header = request.headers.authorization;
  const match = header ? /^Bearer (\S+)$/i.exec(header) : null;
  return match?.[1] ? tokens.verify(match[1]) : null;
}

/** A preHandler that sets `request.guest`, or replies 401 for a missing or invalid token. */
export function authenticate(tokens: GuestTokens): preHandlerAsyncHookHandler {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    request.guest = guestFromRequest(request, tokens);
    if (!request.guest) {
      return sendError(reply, 401, "unauthorized", "A valid guest token is required");
    }
  };
}
