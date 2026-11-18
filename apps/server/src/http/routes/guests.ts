import type { FastifyInstance } from "fastify";
import { requirePlayer } from "../auth.ts";
import type { RouteDeps } from "../route-deps.ts";

/** POST /api/guests issues a guest identity. GET /api/me says who a token belongs to. */
export async function guestRoutes(app: FastifyInstance, { services, auth, rateLimit }: RouteDeps) {
  const { tokens, config } = services;

  app.post(
    "/api/guests",
    // Tokens are free to make, so limit how fast one IP can mint them.
    { config: { rateLimit: rateLimit.perIp(config.guestRateLimit, "1 minute") } },
    async (_request, reply) => reply.code(201).send(tokens.issue()),
  );

  app.get("/api/me", { preHandler: auth }, async (request) => ({
    playerId: requirePlayer(request),
  }));
}
