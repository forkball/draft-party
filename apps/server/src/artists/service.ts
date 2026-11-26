import type {
  ArtistSuggestionKind,
  ArtistSuggestionRequest,
  ArtistSuggestionStatus,
  ArtistSuggestionView,
  CatalogArtist,
  ErrorCode,
  SuggestionEffect,
} from "@draft/api";
import type { Artist, Genre } from "@draft/catalog";
import { splitTiers } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import {
  activeSuggestionEdits,
  getArtistSuggestionForUpdate,
  insertArtistSuggestion,
  listArtistRows,
  listArtistSuggestions,
  setArtistSuggestionStatus,
} from "../db/queries/artists.queries.ts";
import { withTransaction } from "../db/transaction.ts";
import type { Result } from "../rooms/service.ts";
import {
  catalogFromRows,
  isDeepEnough,
  lockCatalog,
  roomGenres,
  tierById,
  type Catalog,
} from "./catalog.ts";
import {
  makePlannedEdit,
  parseChanges,
  planSuggestionEdit,
  stillStands,
  undoEdit,
} from "./edits.ts";

/** Why a suggestion was turned away. */
export type SuggestionError = Extract<
  ErrorCode,
  "artist_not_found" | "artist_exists" | "already_in_tier" | "same_genres"
>;

export const SUGGESTION_ERROR_MESSAGES: Record<SuggestionError, string> = {
  artist_not_found: "There's no artist with that id in the catalog",
  artist_exists: "That artist is already in the catalog",
  already_in_tier: "That artist is already in that tier",
  same_genres: "That artist already has those genres",
};

/** Why an admin's review was turned away. */
export type ReviewError =
  | "suggestion_not_found"
  | "artist_not_found"
  | "artist_exists"
  | "artist_changed"
  | "catalog_too_small"
  | "tier_required"
  | "unusable_name";

export const REVIEW_ERROR_MESSAGES: Record<ReviewError, string> = {
  suggestion_not_found: "There's no submission with that id",
  artist_not_found: "That artist isn't in the catalog anymore",
  artist_exists: "That artist is already in the catalog",
  artist_changed: "That artist has been changed since. Undo the later change first",
  catalog_too_small: "That would leave a tier with too few artists for a full room",
  tier_required: "Pick a tier to add them in",
  unusable_name: "That name has no letters to make an id from",
};

export interface ArtistService {
  /** The whole catalog, as drafts tier it: headliners first, most popular first. */
  listArtists(): Promise<CatalogArtist[]>;
  /** The genres a room can pick, each with the most players it has enough artists for. */
  listRoomGenres(): Promise<Map<Genre, number>>;
  /** Saves a player's suggestion for the maintainers to review. */
  submitSuggestion(
    playerId: string,
    request: ArtistSuggestionRequest,
  ): Promise<Result<{ id: string }, SuggestionError>>;
  /** One status's suggestions, newest first, for an admin to review. */
  listSuggestions(status: ArtistSuggestionStatus): Promise<ArtistSuggestionView[]>;
  /**
   * Marks a suggestion accepted or declined, or reopens it. Accepting a tier change, an
   * addition or a removal edits the artist, in `tier` if given; moving it out of accepted
   * undoes that edit. `adminId` is who's reviewing, for the artist's history.
   */
  setSuggestionStatus(
    id: string,
    status: ArtistSuggestionStatus,
    options: { adminId: string; tier?: number },
  ): Promise<Result<void, ReviewError>>;
}

/** How many suggestions a review page lists at once. */
export const SUGGESTION_LIST_LIMIT = 200;

const ok = { ok: true, value: undefined } as const;
const fail = <E extends string>(error: E) => ({ ok: false, error }) as const;

/** The catalog as players browse it, tiered the way a draft would. */
function tiered(artists: readonly Artist[]): CatalogArtist[] {
  const byId = new Map(artists.map((artist) => [artist.id, artist]));
  return splitTiers(artists).flatMap((ids, i) =>
    ids.map((id) => {
      const { name, genres } = byId.get(id)!;
      return { id, name, tier: i + 1, genres };
    }),
  );
}

export function createArtistService({
  db,
  catalog,
}: {
  db: Pool;
  catalog: Catalog;
}): ArtistService {
  async function listArtists(): Promise<CatalogArtist[]> {
    // The same split a draft makes, so what players see here is what they'd see in a room.
    return tiered(await catalog.getArtists());
  }

  return {
    listArtists,

    async listRoomGenres() {
      return roomGenres(await catalog.getArtists());
    },

    async submitSuggestion(playerId, request) {
      const artists = await listArtists();
      const byId = (id: string | undefined) =>
        id === undefined ? undefined : artists.find((artist) => artist.id === id);

      let row: {
        artist_id: string | null;
        artist_name: string | null;
        current_tier: number | null;
        suggested_tier: number | null;
        current_genres?: Genre[];
        suggested_genres?: Genre[];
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
        case "remove": {
          const artist = byId(request.artistId);
          if (!artist) return { ok: false, error: "artist_not_found" };
          row = {
            artist_id: artist.id,
            artist_name: artist.name,
            current_tier: artist.tier,
            suggested_tier: null,
          };
          break;
        }
        case "genres": {
          const artist = byId(request.artistId);
          if (!artist) return { ok: false, error: "artist_not_found" };
          const same =
            artist.genres.length === request.genres.length &&
            request.genres.every((genre) => artist.genres.includes(genre));
          if (same) return { ok: false, error: "same_genres" };
          row = {
            artist_id: artist.id,
            artist_name: artist.name,
            current_tier: artist.tier,
            suggested_tier: null,
            current_genres: artist.genres,
            suggested_genres: request.genres,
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
        {
          player_id: playerId,
          kind: request.kind,
          note: request.note ?? null,
          current_genres: null,
          suggested_genres: null,
          ...row,
        },
        db,
      );
      return { ok: true, value: { id: inserted!.id } };
    },

    async listSuggestions(status) {
      const rows = await listArtistSuggestions.run({ status, limit: SUGGESTION_LIST_LIMIT }, db);
      const effects = status === "accepted" ? await effectsOf(rows.map((row) => row.id)) : null;
      return rows.map((row) => ({
        id: row.id,
        kind: row.kind as ArtistSuggestionKind,
        artistId: row.artist_id,
        artistName: row.artist_name,
        currentTier: row.current_tier,
        suggestedTier: row.suggested_tier,
        currentGenres: row.current_genres as Genre[] | null,
        suggestedGenres: row.suggested_genres as Genre[] | null,
        note: row.note,
        status: row.status as ArtistSuggestionStatus,
        createdAt: row.created_at.toISOString(),
        submittedBy: row.username,
        effect: effects?.get(row.id) ?? null,
      }));
    },

    async setSuggestionStatus(id, status, { adminId, tier }) {
      // A fresh database gets its artists before the first review reads them.
      await catalog.ready();
      const result = await withTransaction(
        db,
        async (client): Promise<Result<void, ReviewError>> => {
          // One review at a time, so two removals can't both pass the depth check.
          await lockCatalog(client);
          const [suggestion] = await getArtistSuggestionForUpdate.run({ id }, client);
          if (!suggestion) return fail("suggestion_not_found");
          if (suggestion.status === status) return ok;

          const rows = await listArtistRows.run(undefined, client);
          const before = catalogFromRows(rows);
          const options = { playerId: adminId, suggestionId: id };

          if (suggestion.status === "accepted") {
            // Suggestions accepted before edits were recorded have none to undo.
            const [edit] = await activeSuggestionEdits.run({ suggestion_ids: [id] }, client);
            if (edit && !(await undoEdit(client, edit, options))) return fail("artist_changed");
          } else if (status === "accepted") {
            const plan = planSuggestionEdit(suggestion, rows, tier);
            if (!plan.ok) return plan;
            if (plan.value) await makePlannedEdit(client, plan.value, options);
          }

          // Only a change that shrinks the catalog can leave a tier short.
          const after = catalogFromRows(await listArtistRows.run(undefined, client));
          if (after.length < before.length && !isDeepEnough(after)) {
            throw new TooSmall();
          }
          await setArtistSuggestionStatus.run({ id, status }, client);
          return ok;
        },
      ).catch((error: unknown) => {
        if (error instanceof TooSmall) return fail("catalog_too_small");
        throw error;
      });
      if (result.ok) catalog.invalidate();
      return result;
    },
  };

  /**
   * For accepted suggestions: whether each one's edit still stands, and where its artist is
   * now. Suggestions without an edit (something else, or accepted before edits were
   * recorded) aren't in the map.
   */
  async function effectsOf(ids: string[]): Promise<Map<string, SuggestionEffect>> {
    if (ids.length === 0) return new Map();
    await catalog.ready();
    const [edits, rows] = await Promise.all([
      activeSuggestionEdits.run({ suggestion_ids: ids }, db),
      listArtistRows.run(undefined, db),
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const tiers = tierById(catalogFromRows(rows));
    return new Map(
      edits.map((edit) => {
        const changes = parseChanges(edit.changes);
        const tier = tiers.get(edit.artist_id) ?? null;
        // A removal is in effect while the artist is out; anything else, while they're in.
        const wanted = changes.removed?.[1] === true ? tier === null : tier !== null;
        const inEffect = stillStands(byId.get(edit.artist_id)!, changes) && wanted;
        return [edit.suggestion_id, { inEffect, tier }];
      }),
    );
  }
}

/** Rolls the review's transaction back. */
class TooSmall extends Error {}
