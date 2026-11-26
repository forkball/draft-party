import {
  ArtistSuggestionRequestSchema,
  type ArtistSuggestionResponse,
  type CatalogArtist,
  type GenresResponse,
} from "@draft/api";
import type { FastifyInstance } from "fastify";
import { SUGGESTION_ERROR_MESSAGES } from "../../artists/service.ts";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

/** Browsing the artist catalog, and suggesting changes to it. */
export async function artistRoutes(app: FastifyInstance, { services, auth, rateLimit }: RouteDeps) {
  const { artists } = services;

  app.get<{ Reply: CatalogArtist[] }>(
    "/api/artists",
    { config: { rateLimit: rateLimit.perIp(60, "1 minute") } },
    async () => artists.listArtists(),
  );

  app.get<{ Reply: GenresResponse }>(
    "/api/genres",
    { config: { rateLimit: rateLimit.perIp(60, "1 minute") } },
    async () => {
      const genres = await artists.listRoomGenres();
      return { genres: [...genres.keys()], maxPlayers: Object.fromEntries(genres) };
    },
  );

  app.post<{ Reply: ArtistSuggestionResponse }>(
    "/api/artist-suggestions",
    {
      preHandler: [
        auth,
        // Each one is a row someone reads by hand, so keep the volume human.
        rateLimit.all(rateLimit.perIp(30, "1 hour"), rateLimit.perPlayer(10, "1 hour")),
      ],
    },
    async (request, reply) => {
      const body = parse(ArtistSuggestionRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await artists.submitSuggestion(requirePlayer(request), body.data);
      return result.ok
        ? reply.code(201).send(result.value)
        : sendError(reply, result.error, SUGGESTION_ERROR_MESSAGES[result.error]);
    },
  );
}
