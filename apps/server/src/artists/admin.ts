import type {
  AddArtistRequest,
  AdminArtist,
  AdminArtistsResponse,
  ArtistEditView,
  ArtistField,
  EditArtistRequest,
} from "@draft/api";
import { isGenre } from "@draft/api";
import { GENRES } from "@draft/festival";
import { isDeepEnough, tierById } from "@draft/game";
import type { PoolClient } from "pg";
import type { Pool } from "../db/pool.ts";
import { listArtistEdits, listArtistRows } from "../db/queries/artists.queries.ts";
import { withTransaction } from "../db/transaction.ts";
import { noLookup, type LookUpArtist } from "./lookup.ts";
import type { Result } from "../shared/result.ts";
import {
  catalogFromRows,
  decadesOf,
  deezerCheckOf,
  deezerIdOf,
  displayName,
  isListed,
  lockCatalog,
  trackDecadesOf,
  type ArtistRow,
  type Catalog,
} from "./catalog.ts";
import {
  decisionsOf,
  editArtist,
  makePlannedEdit,
  parseChanges,
  planSuggestionEdit,
  type ArtistDecisions,
} from "./edits.ts";

/** Why an admin's edit was turned away. */
export type ArtistEditError =
  | "artist_not_found"
  | "artist_exists"
  | "catalog_too_small"
  | "unknown_genre"
  | "name_required"
  | "tier_required"
  | "unusable_name";

/** Editing artists directly, rather than by accepting a suggestion. Admins only. */
export interface ArtistAdminService {
  /** Every artist, in the catalog or not: the catalog's first, as drafts tier them. */
  list(): Promise<AdminArtistsResponse>;
  /** An artist's edits, newest first, or null for an artist who doesn't exist. */
  history(artistId: string): Promise<ArtistEditView[] | null>;
  edit(
    artistId: string,
    request: EditArtistRequest,
    adminId: string,
  ): Promise<Result<AdminArtist, ArtistEditError>>;
  /**
   * Adds an artist, looking them up on Last.fm first so their listeners set their tier. A
   * lookup that fails goes to `onLookupError`, for the logs.
   */
  add(
    request: AddArtistRequest,
    adminId: string,
    onLookupError?: (error: unknown) => void,
  ): Promise<Result<AdminArtist, ArtistEditError>>;
}

const FIELDS: readonly ArtistField[] = [
  "name",
  "genres",
  "decades",
  "tier",
  "deezerId",
  "added",
  "removed",
];

function view(row: ArtistRow, tiers: Map<string, number>): AdminArtist {
  return {
    id: row.id,
    name: displayName(row),
    genres: (row.genres ?? row.lastfm_genres).filter(isGenre),
    tier: tiers.get(row.id) ?? null,
    deezerId: deezerIdOf(row),
    deezerCheck: deezerCheckOf(row),
    listeners: row.listeners,
    decades: decadesOf(row),
    trackDecades: trackDecadesOf(row),
    imported: row.imported,
    lastfm:
      row.lastfm_name === null
        ? null
        : {
            name: row.lastfm_name,
            listeners: row.listeners,
            genres: row.lastfm_genres,
            deezerId: row.import_deezer_id,
          },
    decisions: decisionsOf(row),
  };
}

/**
 * Why `next`, an artist as an edit would leave them, can't be in the catalog, if they'd be in
 * it: a name another artist there has (ignoring case), or no tier and nothing to rank them by.
 */
function listingProblem(next: ArtistRow, rows: readonly ArtistRow[]): ArtistEditError | null {
  if (!isListed(next)) return null;
  const name = displayName(next).toLowerCase();
  const clash = rows.some(
    (row) => row.id !== next.id && isListed(row) && displayName(row).toLowerCase() === name,
  );
  if (clash) return "artist_exists";
  if (next.tier === null && next.listeners === null) return "tier_required";
  return null;
}

/** Rolls an edit's transaction back. */
class TooSmall extends Error {}

export function createArtistAdminService({
  db,
  catalog,
  lookUp = noLookup,
}: {
  db: Pool;
  catalog: Catalog;
  /** Looks up artists being added. */
  lookUp?: LookUpArtist;
}): ArtistAdminService {
  /**
   * Runs an edit under the catalog's lock, refusing it when it'd leave a tier too small for a
   * full room, and returns the artist as they end up.
   */
  async function editing(
    artistId: (rows: readonly ArtistRow[]) => string,
    change: (
      client: PoolClient,
      rows: readonly ArtistRow[],
    ) => Promise<Result<void, ArtistEditError>>,
  ): Promise<Result<AdminArtist, ArtistEditError>> {
    await catalog.ready();
    const result = await withTransaction(
      db,
      async (client): Promise<Result<AdminArtist, ArtistEditError>> => {
        await lockCatalog(client);
        const rows = await listArtistRows.run(undefined, client);
        const changed = await change(client, rows);
        if (!changed.ok) return changed;

        const before = catalogFromRows(rows);
        const afterRows = await listArtistRows.run(undefined, client);
        const after = catalogFromRows(afterRows);
        if (after.length < before.length && !isDeepEnough(after)) throw new TooSmall();
        const id = artistId(afterRows);
        return {
          ok: true,
          value: view(
            afterRows.find((row) => row.id === id)!,
            tierById(after),
          ),
        };
      },
    ).catch((error: unknown) => {
      if (error instanceof TooSmall) return { ok: false, error: "catalog_too_small" } as const;
      throw error;
    });
    if (result.ok) catalog.invalidate();
    return result;
  }

  return {
    async list() {
      await catalog.ready();
      const rows = await listArtistRows.run(undefined, db);
      const catalogArtists = catalogFromRows(rows);
      const tiers = tierById(catalogArtists);
      const order = new Map(catalogArtists.map((artist, i) => [artist.id, i]));
      const outside = rows
        .filter((row) => !order.has(row.id))
        .sort((a, b) => displayName(a).localeCompare(displayName(b)));
      const inside = rows
        .filter((row) => order.has(row.id))
        .sort((a, b) => order.get(a.id)! - order.get(b.id)!);
      return {
        artists: [...inside, ...outside].map((row) => view(row, tiers)),
        genres: [...GENRES],
      };
    },

    async history(artistId) {
      const rows = await listArtistRows.run(undefined, db);
      if (!rows.some((row) => row.id === artistId)) return null;
      const edits = await listArtistEdits.run({ artist_id: artistId }, db);
      return edits.map((edit) => {
        const changes = parseChanges(edit.changes);
        return {
          id: edit.id,
          createdAt: edit.created_at.toISOString(),
          by: edit.username,
          suggestionId: edit.suggestion_id,
          isUndo: edit.undoes !== null,
          undone: edit.undone,
          changes: FIELDS.flatMap((field) => {
            const change = changes[field];
            return change ? [{ field, before: change[0], after: change[1] }] : [];
          }),
        };
      });
    },

    edit(artistId, request, adminId) {
      return editing(
        () => artistId,
        async (client, rows) => {
          const row = rows.find((r) => r.id === artistId);
          if (!row) return { ok: false, error: "artist_not_found" };

          const update: Partial<ArtistDecisions> = {};
          if (request.name !== undefined) {
            if (request.name === null && row.lastfm_name === null) {
              return { ok: false, error: "name_required" };
            }
            // Kept as an admin's even when it's the import's now, so a later import can't
            // change it.
            update.name = request.name === null ? null : request.name.trim();
          }
          if (request.genres !== undefined) {
            const genres = request.genres;
            if (genres && (!genres.every(isGenre) || new Set(genres).size !== genres.length)) {
              return { ok: false, error: "unknown_genre" };
            }
            update.genres = genres as ArtistDecisions["genres"];
          }
          // Kept as an admin's even when they're their top tracks' now, so a later import or
          // lookup can't change them.
          if (request.decades !== undefined) update.decades = request.decades;
          if (request.tier !== undefined) update.tier = request.tier;
          if (request.deezerId !== undefined) update.deezerId = request.deezerId;
          if (request.listed !== undefined) {
            update.removed = !request.listed;
            // An artist the import doesn't have is only in the catalog when added.
            if (request.listed && !row.imported) update.added = true;
          }

          const problem = listingProblem({ ...row, ...update }, rows);
          if (problem) return { ok: false, error: problem };
          await editArtist(client, artistId, update, { playerId: adminId, suggestionId: null });
          return { ok: true, value: undefined };
        },
      );
    },

    async add(request, adminId, onLookupError) {
      const name = request.name.trim();
      // Before the transaction, so the catalog isn't locked while Last.fm answers.
      const lookup = await lookUp(name, onLookupError);
      let addedId = "";
      return editing(
        () => addedId,
        async (client, rows) => {
          // The same rules as accepting a player's suggestion to add them.
          const plan = planSuggestionEdit(
            {
              kind: "add",
              artist_id: null,
              artist_name: name,
              suggested_tier: request.tier ?? null,
            },
            rows,
            undefined,
            lookup,
          );
          if (!plan.ok) return plan;
          addedId = plan.value!.artistId;
          await makePlannedEdit(client, plan.value!, { playerId: adminId, suggestionId: null });
          return { ok: true, value: undefined };
        },
      );
    },
  };
}
