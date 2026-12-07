import { slugify } from "@draft/catalog";
import { type Decade, type Genre } from "@draft/festival";
import type { PoolClient } from "pg";
import { z } from "zod";
import {
  getArtistRowForUpdate,
  insertArtist,
  insertArtistEdit,
  listCatalogEditsToCarryOver,
  setLookedUpArtist,
  updateArtistFields,
  type Json,
} from "../db/queries/artists.queries.ts";
import type { Result } from "../shared/result.ts";
import type { ArtistLookup } from "./lookup.ts";
import { displayName, isListed, type ArtistRow } from "./rows.ts";

/** What admins decide about an artist: the fields an edit changes. Imports never touch them. */
export interface ArtistDecisions {
  /** Their name, when it isn't the import's. */
  name: string | null;
  /** Their genres, when they aren't the import's. */
  genres: Genre[] | null;
  /**
   * Their decades, as each one's first year, when they aren't the ones their top tracks'
   * years give: a compilation's date can put a 1950s artist in the 1990s.
   */
  decades: Decade[] | null;
  /** The tier they're pinned to, whatever their listeners say. */
  tier: number | null;
  /**
   * Their Deezer artist ID, for samples, when the import's is wrong or missing. The import's
   * own counts too: it says an admin checked it, and keeps it whatever later imports say.
   */
  deezerId: number | null;
  /** In the catalog even when no import has them. */
  added: boolean;
  /** Out of the catalog even when the import has them. */
  removed: boolean;
}

type Field = keyof ArtistDecisions;
const FIELDS: readonly Field[] = [
  "name",
  "genres",
  "decades",
  "tier",
  "deezerId",
  "added",
  "removed",
];

/** What an edit changed: each field, before and after. */
export type Changes = { [F in Field]?: [ArtistDecisions[F], ArtistDecisions[F]] };

const pair = <T extends z.ZodType>(value: T) => z.tuple([value, value]).optional();
const ChangesSchema = z.strictObject({
  name: pair(z.string().nullable()),
  // Unchecked against the genre list, which can lose a genre after the edit was made.
  genres: pair(z.array(z.string()).nullable()),
  decades: pair(z.array(z.int()).nullable()),
  tier: pair(z.int().nullable()),
  deezerId: pair(z.int().nullable()),
  added: pair(z.boolean()),
  removed: pair(z.boolean()),
});

/** An edit's changes, as `artist_edits.changes` stores them. */
export function parseChanges(json: unknown): Changes {
  return ChangesSchema.parse(json) as Changes;
}

export function decisionsOf(row: ArtistRow): ArtistDecisions {
  return {
    name: row.name,
    genres: row.genres as Genre[] | null,
    decades: row.decades as Decade[] | null,
    tier: row.tier,
    deezerId: row.deezer_id,
    added: row.added,
    removed: row.removed,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Whether the artist still has every value `changes` gave them. */
export function stillStands(row: ArtistRow, changes: Changes): boolean {
  const current = decisionsOf(row);
  return FIELDS.every((field) => !changes[field] || same(current[field], changes[field][1]));
}

export interface EditOptions {
  /** The admin making it, or null when nobody recorded who. */
  playerId: string | null;
  /** The suggestion it accepts, or whose acceptance it undoes. */
  suggestionId: string | null;
  /** The edit it undoes. */
  undoes?: number;
}

/**
 * Changes an artist's decisions and adds it to their history. Returns the edit's id, or null
 * when every value was already that. Run it in a transaction, after `lockCatalog`.
 */
export async function editArtist(
  client: PoolClient,
  artistId: string,
  update: Partial<ArtistDecisions>,
  { playerId, suggestionId, undoes }: EditOptions,
): Promise<number | null> {
  const [row] = await getArtistRowForUpdate.run({ id: artistId }, client);
  if (!row) throw new Error(`there's no artist ${artistId}`);
  const before = decisionsOf(row);
  const after = { ...before, ...update };

  const changes: Record<string, [Json, Json]> = {};
  for (const field of FIELDS) {
    if (!same(before[field], after[field])) changes[field] = [before[field], after[field]];
  }
  if (Object.keys(changes).length === 0) return null;

  await updateArtistFields.run({ id: artistId, ...after }, client);
  const [edit] = await insertArtistEdit.run(
    {
      artist_id: artistId,
      player_id: playerId,
      suggestion_id: suggestionId,
      undoes: undoes ?? null,
      changes,
    },
    client,
  );
  return edit!.id;
}

/**
 * Undoes an edit by putting back what each field was before it, as a new edit. Refused, and
 * returns false, when one of those fields has changed again since: that later change would be
 * lost. Imports don't count, because they don't touch these fields.
 */
export async function undoEdit(
  client: PoolClient,
  edit: { id: number; artist_id: string; changes: unknown },
  options: Omit<EditOptions, "undoes">,
): Promise<boolean> {
  const changes = parseChanges(edit.changes);
  const [row] = await getArtistRowForUpdate.run({ id: edit.artist_id }, client);
  if (!row || !stillStands(row, changes)) return false;
  const restore: Partial<ArtistDecisions> = {};
  for (const field of FIELDS) {
    const change = changes[field];
    if (change) Object.assign(restore, { [field]: change[0] });
  }
  await editArtist(client, edit.artist_id, restore, { ...options, undoes: edit.id });
  return true;
}

/** The name to keep for an artist, as an admin's: null when it's the import's anyway. */
export const nameOver = (row: ArtistRow | undefined, name: string): string | null =>
  row?.lastfm_name === name ? null : name;

export type SuggestionEditError =
  "artist_not_found" | "artist_exists" | "tier_required" | "unusable_name";

/** What accepting a suggestion changes. */
export interface PlannedEdit {
  artistId: string;
  /** A new artist's name: their row is created, out of the catalog, before the edit. */
  create?: string;
  /** What Last.fm says about an artist being added, to save as the import's data. */
  lookup?: ArtistLookup;
  update: Partial<ArtistDecisions>;
}

/**
 * What accepting `suggestion` changes, given the table as it is: nothing for "something
 * else". `tierOverride` is the tier the admin picked, if not the suggested one. `lookup` is what
 * Last.fm said about an artist being added: with it, their listeners set their tier, so they
 * need none picked.
 */
export function planSuggestionEdit(
  suggestion: {
    kind: string;
    artist_id: string | null;
    artist_name: string | null;
    suggested_tier: number | null;
    suggested_genres?: string[] | null;
  },
  rows: readonly ArtistRow[],
  tierOverride: number | undefined,
  lookup: ArtistLookup | null = null,
): Result<PlannedEdit | undefined, SuggestionEditError> {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const listed = (id: string | null) => {
    const row = id === null ? undefined : byId.get(id);
    return row !== undefined && isListed(row);
  };
  const tier = tierOverride ?? suggestion.suggested_tier;
  switch (suggestion.kind) {
    case "tier":
      if (!listed(suggestion.artist_id)) return { ok: false, error: "artist_not_found" };
      return { ok: true, value: { artistId: suggestion.artist_id!, update: { tier } } };
    case "add": {
      const name = suggestion.artist_name!;
      const artistId = slugify(name);
      if (!artistId) return { ok: false, error: "unusable_name" };
      // Names with the same slug are the same artist, as in the Last.fm import.
      const taken = rows.some(
        (row) => isListed(row) && (row.id === artistId || slugify(displayName(row)) === artistId),
      );
      if (taken) return { ok: false, error: "artist_exists" };
      // Someone the catalog had before, or an import still has but an admin removed, comes
      // back with the import's data: the lookup only fills in an artist without listeners.
      const row = byId.get(artistId);
      const fill = row?.listeners == null ? (lookup ?? undefined) : undefined;
      // Nothing to rank them by: an admin has to pick their tier.
      if (tier === null && row?.listeners == null && !fill) {
        return { ok: false, error: "tier_required" };
      }
      return {
        ok: true,
        value: {
          artistId,
          create: row ? undefined : name,
          ...(fill && { lookup: fill }),
          update: { added: true, removed: false, tier, ...(row && { name: nameOver(row, name) }) },
        },
      };
    }
    case "remove":
      if (!listed(suggestion.artist_id)) return { ok: false, error: "artist_not_found" };
      return { ok: true, value: { artistId: suggestion.artist_id!, update: { removed: true } } };
    case "genres": {
      if (!listed(suggestion.artist_id)) return { ok: false, error: "artist_not_found" };
      // Kept as an admin's even when they're the import's now, so a later import can't change
      // them.
      const genres = suggestion.suggested_genres as Genre[];
      return { ok: true, value: { artistId: suggestion.artist_id!, update: { genres } } };
    }
    default:
      return { ok: true, value: undefined };
  }
}

/** Makes a planned edit: creates the artist if it's new, then edits them. */
export async function makePlannedEdit(
  client: PoolClient,
  plan: PlannedEdit,
  options: EditOptions,
): Promise<number | null> {
  if (plan.create !== undefined) {
    await insertArtist.run({ id: plan.artistId, lastfm_name: null, name: plan.create }, client);
  }
  if (plan.lookup) {
    const { listeners, genres, deezer, deezerCheck } = plan.lookup;
    await setLookedUpArtist.run(
      { id: plan.artistId, listeners, genres, deezer, deezer_check: deezerCheck },
      client,
    );
  }
  return editArtist(client, plan.artistId, plan.update, options);
}

/**
 * Brings over the edits admins made while the catalog was a file (`catalog_edits`), oldest
 * first, each linked to its suggestion so reopening it still undoes it. An artist the file no
 * longer has gets a row out of the catalog, so the suggestion's history keeps them.
 */
export async function carryOverCatalogEdits(client: PoolClient): Promise<void> {
  const edits = await listCatalogEditsToCarryOver.run(undefined, client);
  for (const edit of edits) {
    const options = { playerId: null, suggestionId: edit.suggestion_id };
    if (edit.kind === "add") {
      await insertArtist.run({ id: edit.artist_id, lastfm_name: null, name: edit.name }, client);
      const [row] = await getArtistRowForUpdate.run({ id: edit.artist_id }, client);
      await editArtist(
        client,
        edit.artist_id,
        { added: true, removed: false, tier: edit.tier, name: nameOver(row, edit.name!) },
        options,
      );
    } else {
      await insertArtist.run(
        { id: edit.artist_id, lastfm_name: edit.suggested_name ?? edit.artist_id, name: null },
        client,
      );
      const update = edit.kind === "tier" ? { tier: edit.tier } : { removed: true };
      await editArtist(client, edit.artist_id, update, options);
    }
  }
}
