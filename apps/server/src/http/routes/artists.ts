import {
  ArtistSuggestionRequestSchema,
  type ArtistSample,
  type ArtistSuggestionResponse,
  type CatalogArtist,
  type GenresResponse,
} from "@draft/api";
import type { FastifyInstance } from "fastify";
import { DeezerError } from "../../artists/samples.ts";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

/** Browsing the artist catalog, and suggesting changes to it. */
export async function artistRoutes(app: FastifyInstance, { services, auth, rateLimit }: RouteDeps) {
  const { artists, samples } = services;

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

  // Open to anyone, like the results it plays on. Each press is at most one Deezer request a
  // few minutes, thanks to the cache, so the limit is only against scripts.
  app.get<{ Params: { id: string }; Reply: ArtistSample }>(
    "/api/artists/:id/sample",
    { config: { rateLimit: rateLimit.perIp(120, "1 minute") } },
    async (request, reply) => {
      try {
        const result = await samples.sample(request.params.id);
        return result.ok ? result.value : sendError(reply, result.error);
      } catch (error) {
        if (!(error instanceof DeezerError)) throw error;
        // A warning: players see "no sample right now", but many of these mean Deezer changed.
        request.log.warn({ err: error, artistId: request.params.id }, "sample from Deezer failed");
        return sendError(reply, "sample_unavailable");
      }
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
      const result = await artists.submitSuggestion(requirePlayer(request), body);
      return result.ok ? reply.code(201).send(result.value) : sendError(reply, result.error);
    },
  );
}
