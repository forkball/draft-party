import {
  ListArtistSuggestionsQuerySchema,
  UpdateArtistSuggestionRequestSchema,
  type ArtistSuggestionView,
} from "@draft/api";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { REVIEW_ERROR_MESSAGES } from "../../artists/service.ts";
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
      if (!id.success) {
        return sendError(reply, "suggestion_not_found", REVIEW_ERROR_MESSAGES.suggestion_not_found);
      }
      const result = await artists.setSuggestionStatus(id.data, body.data.status, {
        adminId: requirePlayer(request),
        tier: body.data.tier,
      });
      if (!result.ok) {
        // The admin page always sends a tier and a usable name, so these are only for API callers.
        const code =
          result.error === "tier_required" || result.error === "unusable_name"
            ? "validation_failed"
            : result.error;
        return sendError(reply, code, REVIEW_ERROR_MESSAGES[result.error]);
      }
      return reply.code(204).send();
    },
  );
}
