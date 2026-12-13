import { z } from "zod";
import { DEEZER_CHECKS } from "@draft/festival";
import { GENRES } from "@draft/festival";
import { TOP_TRACKS } from "./years.ts";

/** Lowercase letters and digits, in groups joined by single hyphens: `the-national`. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ArtistSchema = z.strictObject({
  /** A stable slug. Lineups and votes will refer to artists by it, so it never changes. */
  id: z.string().regex(SLUG, "must be a lowercase slug, like the-national"),
  name: z.string().trim().min(1, "can't be empty"),
  /** Bigger means more popular. Only the order matters: tiers come from percentiles. */
  popularity: z.number().positive("must be greater than 0"),
  /** Most fitting first. Empty when the import found none it recognises. */
  genres: z
    .array(z.enum(GENRES))
    .refine((genres) => new Set(genres).size === genres.length, "lists a genre twice")
    .default([]),
  /**
   * Their artist ID on Deezer, where players hear a sample of them. Missing when nothing
   * matched them. The import keeps it, so only new artists are looked up.
   */
  deezer: z.int().positive("must be a Deezer artist ID").optional(),
  /** Why the backfill wasn't sure of `deezer`, for an admin to check. */
  deezer_check: z.enum(DEEZER_CHECKS).optional(),
  /**
   * The years their top tracks on Deezer first came out, most played first. Missing until the
   * years backfill has looked them up, and empty when it found no dates.
   */
  years: z
    .array(z.int().min(1900, "must be a year").max(2100, "must be a year"))
    .max(TOP_TRACKS, `lists more than ${TOP_TRACKS} years`)
    .optional(),
  /**
   * Who they are on MusicBrainz, as the years backfill found them, so later runs needn't find
   * them again: the IDs it searches releases by (theirs, a namesake's, and the bands they were
   * members of) and the first year they could have released anything, when MusicBrainz says.
   * Missing until the backfill has found them. Delete it to have them found again.
   */
  musicbrainz: z
    .strictObject({
      ids: z.array(z.uuid("must be a MusicBrainz ID")).min(1, "can't be empty"),
      start: z.int().min(1000, "must be a year").max(2100, "must be a year").optional(),
    })
    .optional(),
});

export type Artist = z.infer<typeof ArtistSchema>;

/** Thrown when a catalog file can't be read or fails validation. Lists every problem found. */
export class CatalogError extends Error {
  override name = "CatalogError";
  // Plain fields, not parameter properties, so Node can run the import script without a build.
  readonly path: string;
  readonly problems: string[];

  constructor(path: string, problems: string[], options?: ErrorOptions) {
    super(
      `Invalid artist catalog ${path}:\n${problems.map((p) => `  - ${p}`).join("\n")}`,
      options,
    );
    this.path = path;
    this.problems = problems;
  }
}

/** Entries are numbered from 1, as a person counts them in the file. */
function label(index: number, raw: unknown): string {
  const id =
    typeof raw === "object" && raw !== null && "id" in raw && typeof raw.id === "string"
      ? ` (id "${raw.id}")`
      : "";
  return `entry ${index + 1}${id}`;
}

/**
 * Validates parsed YAML as a list of artists. Duplicate ids and names (ignoring case) are
 * errors, because a name shown twice in one draft would confuse players.
 */
export function parseCatalog(data: unknown, path: string): Artist[] {
  if (!Array.isArray(data)) {
    throw new CatalogError(path, ["must be a list of artists"]);
  }

  const problems: string[] = [];
  const artists: Artist[] = [];
  const ids = new Map<string, number>();
  const names = new Map<string, number>();

  data.forEach((raw: unknown, index) => {
    const where = label(index, raw);
    const result = ArtistSchema.safeParse(raw);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path.join(".");
        problems.push(`${where}: ${field ? `${field}: ` : ""}${issue.message}`);
      }
      return;
    }

    const artist = result.data;
    const sameId = ids.get(artist.id);
    if (sameId !== undefined) {
      problems.push(`${where}: duplicate id "${artist.id}" (also entry ${sameId + 1})`);
    } else {
      ids.set(artist.id, index);
    }

    const key = artist.name.toLowerCase();
    const sameName = names.get(key);
    if (sameName !== undefined) {
      problems.push(`${where}: duplicate name "${artist.name}" (also entry ${sameName + 1})`);
    } else {
      names.set(key, index);
    }

    artists.push(artist);
  });

  if (problems.length > 0) throw new CatalogError(path, problems);
  return artists;
}
