import type {
  ArtistSuggestionKind,
  ArtistSuggestionRequest,
  ArtistSuggestionStatus,
  ArtistSuggestionView,
  CatalogArtist,
  ErrorCode,
} from "@draft/api";
import type { CatalogSource } from "@draft/catalog";
import { splitTiers } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import {
  insertArtistSuggestion,
  listArtistSuggestions,
  setArtistSuggestionStatus,
} from "../db/queries/artists.queries.ts";
import type { Result } from "../rooms/service.ts";

/** Why a suggestion was turned away. */
export type SuggestionError = Extract<
  ErrorCode,
  "artist_not_found" | "artist_exists" | "already_in_tier"
>;

export const SUGGESTION_ERROR_MESSAGES: Record<SuggestionError, string> = {
  artist_not_found: "There's no artist with that id in the catalog",
  artist_exists: "That artist is already in the catalog",
  already_in_tier: "That artist is already in that tier",
};

export interface ArtistService {
  /** The whole catalog, as drafts tier it: headliners first, most popular first. */
  listArtists(): Promise<CatalogArtist[]>;
  /** Saves a player's suggestion for the maintainers to review. */
  submitSuggestion(
    playerId: string,
    request: ArtistSuggestionRequest,
  ): Promise<Result<{ id: string }, SuggestionError>>;
  /** One status's suggestions, newest first, for an admin to review. */
  listSuggestions(status: ArtistSuggestionStatus): Promise<ArtistSuggestionView[]>;
  /** Marks a suggestion accepted or declined, or reopens it. False if there's none with that id. */
  setSuggestionStatus(id: string, status: ArtistSuggestionStatus): Promise<boolean>;
}

/** How many suggestions a review page lists at once. */
export const SUGGESTION_LIST_LIMIT = 200;

export function createArtistService({
  db,
  catalog,
}: {
  db: Pool;
  catalog: CatalogSource;
}): ArtistService {
  async function listArtists(): Promise<CatalogArtist[]> {
    const artists = await catalog.getArtists();
    const names = new Map(artists.map((artist) => [artist.id, artist.name]));
    // The same split a draft makes, so what players see here is what they'd see in a room.
    return splitTiers(artists).flatMap((ids, i) =>
      ids.map((id) => ({ id, name: names.get(id)!, tier: i + 1 })),
    );
  }

  return {
    listArtists,

    async submitSuggestion(playerId, request) {
      const artists = await listArtists();
      const byId = (id: string | undefined) =>
        id === undefined ? undefined : artists.find((artist) => artist.id === id);

      let row: {
        artist_id: string | null;
        artist_name: string | null;
        current_tier: number | null;
        suggested_tier: number | null;
      };
      switch (request.kind) {
        case "tier": {
          const artist = byId(request.artistId);
          if (!artist) return { ok: false, error: "artist_not_found" };
          if (artist.tier === request.tier) return { ok: false, error: "already_in_tier" };
          row = {
            artist_id: artist.id,
            artist_name: artist.name,
            current_tier: artist.tier,
            suggested_tier: request.tier,
          };
          break;
        }
        case "add": {
          const name = request.name.trim();
          const key = name.toLowerCase();
          if (artists.some((artist) => artist.name.toLowerCase() === key)) {
            return { ok: false, error: "artist_exists" };
          }
          row = {
            artist_id: null,
            artist_name: name,
            current_tier: null,
            suggested_tier: request.tier ?? null,
          };
          break;
        }
        case "other": {
          const artist = byId(request.artistId);
          if (request.artistId !== undefined && !artist) {
            return { ok: false, error: "artist_not_found" };
          }
          row = {
            artist_id: artist?.id ?? null,
            artist_name: artist?.name ?? null,
            current_tier: artist?.tier ?? null,
            suggested_tier: null,
          };
          break;
        }
      }

      const [inserted] = await insertArtistSuggestion.run(
        { player_id: playerId, kind: request.kind, note: request.note ?? null, ...row },
        db,
      );
      return { ok: true, value: { id: inserted!.id } };
    },

    async listSuggestions(status) {
      const rows = await listArtistSuggestions.run({ status, limit: SUGGESTION_LIST_LIMIT }, db);
      return rows.map((row) => ({
        id: row.id,
        kind: row.kind as ArtistSuggestionKind,
        artistId: row.artist_id,
        artistName: row.artist_name,
        currentTier: row.current_tier,
        suggestedTier: row.suggested_tier,
        note: row.note,
        status: row.status as ArtistSuggestionStatus,
        createdAt: row.created_at.toISOString(),
        submittedBy: row.username,
      }));
    },

    async setSuggestionStatus(id, status) {
      const rows = await setArtistSuggestionStatus.run({ id, status }, db);
      return rows.length > 0;
    },
  };
}
