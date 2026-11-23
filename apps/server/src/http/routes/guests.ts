import type { FastifyInstance } from "fastify";
import { identityFromRequest } from "../auth.ts";
import type { RouteDeps } from "../route-deps.ts";

/**
 * POST /api/guests issues a guest identity. Called with an account token, as
 * the web app does when signing out, the guest remembers that account's
 * player, so it can't vote with the crowd in that player's rooms.
 */
export async function guestRoutes(app: FastifyInstance, { services, rateLimit }: RouteDeps) {
  const { tokens, config } = services;

  app.post(
    "/api/guests",
    // Tokens are free to make, so limit how fast one IP can mint them.
    { config: { rateLimit: rateLimit.perIp(config.guestRateLimit, "1 minute") } },
    async (request, reply) => {
      const identity = identityFromRequest(request, tokens);
      return reply.code(201).send(tokens.issue(identity?.signedIn ? identity.playerId : undefined));
    },
  );
}
