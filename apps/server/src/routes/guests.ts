import type { FastifyInstance } from "fastify";
import type { AppContext } from "../context.ts";

/** POST /api/guests issues a guest identity. GET /api/me says who a token belongs to. */
export async function guestRoutes(app: FastifyInstance, { tokens, auth, rateLimit }: AppContext) {
  app.post(
    "/api/guests",
    // Tokens are free to make, so limit how fast one IP can mint them.
    { config: { rateLimit: rateLimit.perIp(10, "1 minute") } },
    async (_request, reply) => reply.code(201).send(tokens.issue()),
  );

  app.get("/api/me", { preHandler: auth }, async (request) => ({
    guestId: request.guest!.guestId,
  }));
}
