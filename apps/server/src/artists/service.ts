import type {
  ArtistSuggestionKind,
  ArtistSuggestionRequest,
  ArtistSuggestionStatus,
  ArtistSuggestionView,
  CatalogArtist,
  ErrorCode,
} from "@draft/api";
import { slugify, type Artist } from "@draft/catalog";
import { splitTiers } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import {
  deleteCatalogEdit,
  getArtistSuggestionForUpdate,
  insertArtistSuggestion,
  insertCatalogEdit,
  listArtistSuggestions,
  setArtistSuggestionStatus,
} from "../db/queries/artists.queries.ts";
import { withTransaction } from "../db/transaction.ts";
import type { Result } from "../rooms/service.ts";
import {
  applyCatalogEdits,
  isDeepEnough,
  loadCatalogEdits,
  type Catalog,
  type CatalogEdit,
} from "./catalog.ts";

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

/** Why an admin's review was turned away. */
export type ReviewError =
  | "suggestion_not_found"
  | "artist_not_found"
  | "artist_exists"
  | "catalog_too_small"
  | "tier_required"
  | "unusable_name";

export const REVIEW_ERROR_MESSAGES: Record<ReviewError, string> = {
  suggestion_not_found: "There's no submission with that id",
  artist_not_found: "That artist isn't in the catalog anymore",
  artist_exists: "That artist is already in the catalog",
  catalog_too_small: "That would leave a tier with too few artists for a full room",
  tier_required: "Pick a tier to add them in",
  unusable_name: "That name has no letters to make an id from",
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
  /**
   * Marks a suggestion accepted or declined, or reopens it. Accepting a tier change, an
   * addition or a removal applies it to the catalog, in `tier` if given; moving it out of
   * accepted undoes that.
   */
  setSuggestionStatus(
    id: string,
    status: ArtistSuggestionStatus,
    tier?: number,
  ): Promise<Result<void, ReviewError>>;
}

/** How many suggestions a review page lists at once. */
export const SUGGESTION_LIST_LIMIT = 200;

const ok = { ok: true, value: undefined } as const;
const fail = <E extends string>(error: E) => ({ ok: false, error }) as const;

/** The catalog as players browse it, tiered the way a draft would. */
function tiered(artists: readonly Artist[]): CatalogArtist[] {
  const names = new Map(artists.map((artist) => [artist.id, artist.name]));
  return splitTiers(artists).flatMap((ids, i) =>
    ids.map((id) => ({ id, name: names.get(id)!, tier: i + 1 })),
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

    async setSuggestionStatus(id, status, tier) {
      const result = await withTransaction(
        db,
        async (client): Promise<Result<void, ReviewError>> => {
          // One review at a time, so two removals can't both pass the depth check.
          await client.query("select pg_advisory_xact_lock(hashtext('catalog_edits'))");
          const [suggestion] = await getArtistSuggestionForUpdate.run({ id }, client);
          if (!suggestion) return fail("suggestion_not_found");
          if (suggestion.status === status) return ok;

          const base = await catalog.base.getArtists();
          const edits = await loadCatalogEdits(client);
          const before = applyCatalogEdits(base, edits);
          let after = before;

          if (suggestion.status === "accepted") {
            // Undo: the catalog as if this suggestion's edit had never been made.
            after = applyCatalogEdits(
              base,
              edits.filter((edit) => edit.suggestionId !== id),
            );
            await deleteCatalogEdit.run({ suggestion_id: id }, client);
          } else if (status === "accepted") {
            const edit = editFor(suggestion, before, tier);
            if (!edit.ok) return edit;
            if (edit.value) {
              after = applyCatalogEdits(base, [...edits, edit.value]);
              const { artistId, kind } = edit.value;
              await insertCatalogEdit.run(
                {
                  suggestion_id: id,
                  kind,
                  artist_id: artistId,
                  name: edit.value.kind === "add" ? edit.value.name : null,
                  tier: edit.value.kind === "remove" ? null : edit.value.tier,
                },
                client,
              );
            }
          }

          // Only a change that shrinks the catalog can leave a tier short.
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
}

/** Rolls the review's transaction back. */
class TooSmall extends Error {}

/** What accepting `suggestion` changes in the catalog, if anything. */
function editFor(
  suggestion: {
    kind: string;
    artist_id: string | null;
    artist_name: string | null;
    suggested_tier: number | null;
  },
  current: readonly Artist[],
  tierOverride: number | undefined,
): Result<CatalogEdit | undefined, ReviewError> {
  const has = (artistId: string | null) => current.some((artist) => artist.id === artistId);
  const tier = tierOverride ?? suggestion.suggested_tier;
  switch (suggestion.kind) {
    case "tier":
      if (!has(suggestion.artist_id)) return fail("artist_not_found");
      return { ok: true, value: { kind: "tier", artistId: suggestion.artist_id!, tier: tier! } };
    case "add": {
      if (tier === null) return fail("tier_required");
      const name = suggestion.artist_name!;
      const artistId = slugify(name);
      if (!artistId) return fail("unusable_name");
      // Names with the same slug are the same artist, as in the Last.fm import.
      if (has(artistId) || current.some((a) => slugify(a.name) === artistId)) {
        return fail("artist_exists");
      }
      return { ok: true, value: { kind: "add", artistId, name, tier } };
    }
    case "remove":
      if (!has(suggestion.artist_id)) return fail("artist_not_found");
      return { ok: true, value: { kind: "remove", artistId: suggestion.artist_id! } };
    default:
      return { ok: true, value: undefined };
  }
}
