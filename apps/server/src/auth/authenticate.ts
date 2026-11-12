import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { sendError } from "../http/errors.ts";
import type { GuestTokens } from "./guest-token.ts";

declare module "fastify" {
  interface FastifyRequest {
    /** The signed-in player's ID. Set by `authenticate`, so only on routes that use it. */
    playerId: string | null;
  }
}

/** Reads the player ID from `Authorization: Bearer <token>`, or null if there's no valid token. */
export function playerIdFromRequest(request: FastifyRequest, tokens: GuestTokens): string | null {
  const header = request.headers.authorization;
  const match = header ? /^Bearer (\S+)$/i.exec(header) : null;
  return (match?.[1] && tokens.verify(match[1])?.playerId) || null;
}

/** A preHandler that sets `request.playerId`, or replies 401 for a missing or invalid token. */
export function authenticate(tokens: GuestTokens): preHandlerAsyncHookHandler {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    request.playerId = playerIdFromRequest(request, tokens);
    if (!request.playerId) {
      return sendError(reply, 401, "unauthorized", "A valid guest token is required");
    }
  };
}
