import {
  AddArtistRequestSchema,
  EditArtistRequestSchema,
  ListArtistSuggestionsQuerySchema,
  UpdateArtistSuggestionRequestSchema,
  type AdminArtistsResponse,
  type ArtistEditView,
  type ArtistSuggestionView,
  type ErrorCode,
} from "@draft/api";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { ARTIST_EDIT_ERROR_MESSAGES, type ArtistEditError } from "../../artists/admin.ts";
import { REVIEW_ERROR_MESSAGES } from "../../artists/service.ts";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

interface IdParams {
  id: string;
}

const EDIT_ERROR_CODES: Record<ArtistEditError, ErrorCode> = {
  artist_not_found: "artist_not_found",
  artist_exists: "artist_exists",
  catalog_too_small: "catalog_too_small",
  // Checks the request schemas can't make, which are still the request's fault.
  unknown_genre: "validation_failed",
  name_required: "validation_failed",
  tier_required: "validation_failed",
  unusable_name: "validation_failed",
};

const sendEditError = (reply: FastifyReply, error: ArtistEditError) =>
  sendError(reply, EDIT_ERROR_CODES[error], ARTIST_EDIT_ERROR_MESSAGES[error]);

/**
 * Reviewing players' submissions, and editing artists. Admins only: the flag is set by hand
 * in the database.
 */
export async function adminRoutes(app: FastifyInstance, { services, auth }: RouteDeps) {
  const { accounts, artists, artistAdmin } = services;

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

  app.get<{ Reply: AdminArtistsResponse }>(
    "/api/admin/artists",
    { preHandler: [auth, requireAdmin] },
    () => artistAdmin.list(),
  );

  app.get<{ Params: IdParams; Reply: ArtistEditView[] }>(
    "/api/admin/artists/:id/edits",
    { preHandler: [auth, requireAdmin] },
    async (request, reply) => {
      const history = await artistAdmin.history(request.params.id);
      if (!history) return sendEditError(reply, "artist_not_found");
      return history;
    },
  );

  app.patch<{ Params: IdParams }>(
    "/api/admin/artists/:id",
    { preHandler: [auth, requireAdmin] },
    async (request, reply) => {
      const body = parse(EditArtistRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await artistAdmin.edit(request.params.id, body.data, requirePlayer(request));
      if (!result.ok) return sendEditError(reply, result.error);
      return result.value;
    },
  );

  app.post("/api/admin/artists", { preHandler: [auth, requireAdmin] }, async (request, reply) => {
    const body = parse(AddArtistRequestSchema, request.body);
    if (!body.ok) return sendError(reply, "validation_failed", body.message);
    const result = await artistAdmin.add(body.data, requirePlayer(request));
    if (!result.ok) return sendEditError(reply, result.error);
    return reply.code(201).send(result.value);
  });
}
