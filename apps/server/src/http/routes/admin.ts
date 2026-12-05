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
import type { ArtistEditError } from "../../artists/admin.ts";
import type { ReviewError } from "../../artists/service.ts";
import { requirePlayer } from "../auth.ts";
import { errorSender, sendError } from "../errors.ts";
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
  unusable_name: "validation_failed",
  tier_required: "tier_required",
};

const REVIEW_ERROR_CODES: Record<ReviewError, ErrorCode> = {
  suggestion_not_found: "suggestion_not_found",
  artist_not_found: "artist_not_found",
  artist_exists: "artist_exists",
  artist_changed: "artist_changed",
  catalog_too_small: "catalog_too_small",
  // The admin page always sends a usable name, so this is only for API callers.
  unusable_name: "validation_failed",
  tier_required: "tier_required",
};

const sendEditError = errorSender(EDIT_ERROR_CODES, {
  unknown_genre: "Pick genres from the list, each once",
  name_required: "No import has a name for this artist, so give them one",
  unusable_name: "That name has no letters to make an id from",
});
const sendReviewError = errorSender(REVIEW_ERROR_CODES, {
  unusable_name: "That name has no letters to make an id from",
});

/**
 * Reviewing players' submissions, and editing artists. Admins only: the flag is set by hand
 * in the database.
 */
export async function adminRoutes(app: FastifyInstance, { services, auth }: RouteDeps) {
  const { accounts, artists, artistAdmin, artistYears } = services;

  // Checked on every request, not read from the token, so revoking the flag takes effect at once.
  async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
    if (!request.signedIn) {
      return sendError(reply, "not_signed_in");
    }
    const account = await accounts.getAccount(requirePlayer(request));
    if (!account?.isAdmin) return sendError(reply, "not_admin");
  }

  app.get<{ Reply: ArtistSuggestionView[] }>(
    "/api/admin/artist-suggestions",
    { preHandler: [auth, requireAdmin] },
    async (request) => {
      const query = parse(ListArtistSuggestionsQuerySchema, request.query);
      return artists.listSuggestions(query.status);
    },
  );

  app.patch<{ Params: IdParams }>(
    "/api/admin/artist-suggestions/:id",
    { preHandler: [auth, requireAdmin] },
    async (request, reply) => {
      const body = parse(UpdateArtistSuggestionRequestSchema, request.body);
      // A malformed id is just a suggestion that doesn't exist.
      const id = z.uuid().safeParse(request.params.id);
      if (!id.success) return sendReviewError(reply, "suggestion_not_found");
      const result = await artists.setSuggestionStatus(id.data, body.status, {
        adminId: requirePlayer(request),
        tier: body.tier,
        onLookupError: (error) => request.log.warn({ err: error }, "Last.fm lookup failed"),
      });
      if (!result.ok) return sendReviewError(reply, result.error);
      // An addition it accepted gets its years.
      if (body.status === "accepted") artistYears.catchUp(request.log);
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
      const result = await artistAdmin.edit(request.params.id, body, requirePlayer(request));
      if (!result.ok) return sendEditError(reply, result.error);
      // Their years come from their Deezer page.
      if (body.deezerId !== undefined) artistYears.refresh(result.value.id, request.log);
      return result.value;
    },
  );

  app.post("/api/admin/artists", { preHandler: [auth, requireAdmin] }, async (request, reply) => {
    const body = parse(AddArtistRequestSchema, request.body);
    const result = await artistAdmin.add(body, requirePlayer(request), (error) =>
      request.log.warn({ err: error, name: body.name }, "Last.fm lookup failed"),
    );
    if (!result.ok) return sendEditError(reply, result.error);
    artistYears.catchUp(request.log);
    return reply.code(201).send(result.value);
  });
}
