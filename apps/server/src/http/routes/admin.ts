import {
  ListArtistSuggestionsQuerySchema,
  UpdateArtistSuggestionRequestSchema,
  type ArtistSuggestionView,
} from "@draft/api";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

interface IdParams {
  id: string;
}

/** Reviewing players' submissions. Admins only: the flag is set by hand in the database. */
export async function adminRoutes(app: FastifyInstance, { services, auth }: RouteDeps) {
  const { accounts, artists } = services;

  // Checked on every request, not read from the token, so revoking the flag takes effect at once.
  async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
    if (!request.signedIn) {
      return sendError(reply, "not_signed_in", "Sign in to do that");
    }
    const account = await accounts.getAccount(requirePlayer(request));
    if (!account?.isAdmin) return sendError(reply, "not_admin", "Only admins can do that");
  }

  app.get<{ Reply: ArtistSuggestionView[] }>(
    "/api/admin/artist-suggestions",
    { preHandler: [auth, requireAdmin] },
    async (request, reply) => {
      const query = parse(ListArtistSuggestionsQuerySchema, request.query);
      if (!query.ok) return sendError(reply, "validation_failed", query.message);
      return artists.listSuggestions(query.data.status);
    },
  );

  app.patch<{ Params: IdParams }>(
    "/api/admin/artist-suggestions/:id",
    { preHandler: [auth, requireAdmin] },
    async (request, reply) => {
      const body = parse(UpdateArtistSuggestionRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      // A malformed id is just a suggestion that doesn't exist.
      const id = z.uuid().safeParse(request.params.id);
      const updated = id.success && (await artists.setSuggestionStatus(id.data, body.data.status));
      if (!updated) {
        return sendError(reply, "suggestion_not_found", "There's no submission with that id");
      }
      return reply.code(204).send();
    },
  );
}
