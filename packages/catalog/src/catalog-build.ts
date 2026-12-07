import { Document, isPair, visit } from "yaml";
import { GENRES, type Genre } from "@draft/festival";
import type { ChartArtist, LibraryArtist } from "./lastfm.ts";
import { fixName, isExcluded } from "./names.ts";
import type { Artist } from "./schema.ts";
import { slugify } from "./slug.ts";

/**
 * Builds the catalog from what Last.fm says: the artists a group of users listen to, or the
 * global top-artists chart, ranked by listener count, written out as `artists.yml`. Only
 * `scripts/import-lastfm.ts` uses this.
 */

export interface Candidate {
  /** The spelling with the most plays across the libraries. */
  name: string;
  /** Each user's share of their own plays that went to this artist, added up. */
  score: number;
  /** How many of the users have played this artist. */
  users: number;
}

/**
 * Merges libraries into one ranking, highest score first. Each user counts equally, whatever
 * the size of their library: an artist scores the share of each user's plays it got, so one
 * heavy listener can't outweigh the rest. Spellings with the same slug are one artist.
 */
export function aggregateLibraries(libraries: LibraryArtist[][]): Candidate[] {
  const bySlug = new Map<string, Candidate & { plays: Map<string, number> }>();
  for (const library of libraries) {
    const total = library.reduce((sum, a) => sum + Math.max(0, a.playcount), 0);
    if (total === 0) continue;
    const counted = new Set<string>();
    for (const { name: raw, playcount } of library) {
      const name = raw.trim();
      const slug = slugify(name);
      if (!slug || !(playcount > 0)) continue;
      let entry = bySlug.get(slug);
      if (!entry) {
        entry = { name, score: 0, users: 0, plays: new Map() };
        bySlug.set(slug, entry);
      }
      entry.score += playcount / total;
      if (!counted.has(slug)) entry.users += 1;
      counted.add(slug);
      entry.plays.set(name, (entry.plays.get(name) ?? 0) + playcount);
    }
  }
  return [...bySlug.values()]
    .map(({ plays, score, users }) => {
      const [name] = [...plays].reduce((best, next) => (next[1] > best[1] ? next : best));
      // Fixed before the lookups, so they count the right spelling's listeners.
      return { name: fixName(name), score, users };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export interface CatalogBuild {
  artists: Artist[];
  /** Chart entries left out, with why, for the person running the import to check. */
  skipped: string[];
}

/**
 * Turns chart entries into catalog entries, popularity = listeners.
 *
 * Names with the same slug are one artist under different spellings (`JAY-Z` and `JAŸ-Z`,
 * `Beyonce` and `Beyoncé`): the one with the most listeners stays. Their listeners overlap,
 * so they aren't added up. An artist already in `existing` under a name with the same slug
 * keeps its id, because lineups and votes refer to it.
 */
export function buildCatalog(
  chart: ChartArtist[],
  existing: Pick<Artist, "id" | "name">[] = [],
): CatalogBuild {
  const existingIds = new Map(existing.map((a) => [slugify(a.name), a.id]));
  const skipped: string[] = [];

  // Chart order decides who makes the cut, so each artist keeps its first place.
  const bySlug = new Map<string, ChartArtist>();
  for (const entry of chart) {
    const name = entry.name.trim();
    if (!(entry.listeners > 0)) {
      skipped.push(`${name}: no listener count`);
      continue;
    }
    const slug = slugify(name);
    if (!slug) {
      skipped.push(`${name}: no Latin letters to make an id from`);
      continue;
    }
    if (isExcluded(name)) {
      skipped.push(`${name}: excluded`);
      continue;
    }
    const seen = bySlug.get(slug);
    if (!seen) {
      bySlug.set(slug, { name, listeners: entry.listeners });
    } else if (entry.listeners > seen.listeners) {
      skipped.push(`${seen.name}: same artist as ${name}`);
      bySlug.set(slug, { name, listeners: entry.listeners });
    } else {
      skipped.push(`${name}: same artist as ${seen.name}`);
    }
  }

  // Ids of artists staying in the catalog, so a new artist's id can't take one first.
  const reserved = new Set([...bySlug.keys()].flatMap((slug) => existingIds.get(slug) ?? []));
  const usedIds = new Set<string>();
  const artists: Artist[] = [];
  for (const [slug, { name, listeners }] of bySlug) {
    let id = existingIds.get(slug);
    if (id === undefined) {
      id = slug;
      for (let n = 2; usedIds.has(id) || reserved.has(id); n++) id = `${slug}-${n}`;
    }
    usedIds.add(id);
    artists.push({ id, name: fixName(name), popularity: listeners, genres: [] });
  }

  return { artists, skipped };
}

export interface ArtistInfo {
  listeners: number;
  genres: Genre[];
}

export interface PickOptions {
  /** How many to take in ranking order, whatever their genres. */
  count: number;
  /** Then keep going down the ranking, for genres with fewer artists than this. */
  perGenre: number;
  /** Give up on short genres after looking up this many candidates. */
  maxLookups: number;
  /** Looks up one candidate. The caller paces the requests. */
  lookup: (name: string) => Promise<ArtistInfo>;
  /**
   * How many lookups to run at once. Waiting for each answer before the next request would
   * use a fraction of Last.fm's rate limit. A few lookups past the last pick are wasted.
   * Default 1.
   */
  readAhead?: number;
}

export interface LibraryPick extends ArtistInfo {
  name: string;
}

export interface LibraryPicks {
  picks: LibraryPick[];
  /** Artists per genre among the picks. */
  perGenre: Map<Genre, number>;
}

/**
 * Picks the catalog from the aggregated ranking: the top `count`, then, further down, only
 * artists in a genre that's still short, so a genre filter has enough to fill a room. Artists
 * Last.fm has no listener count for are skipped.
 */
export async function pickFromLibraries(
  candidates: Candidate[],
  { count, perGenre: target, maxLookups, lookup, readAhead = 1 }: PickOptions,
): Promise<LibraryPicks> {
  const picks: LibraryPick[] = [];
  const perGenre = new Map<Genre, number>(GENRES.map((genre) => [genre, 0]));
  const short = (genre: Genre) => perGenre.get(genre)! < target;
  const end = Math.min(candidates.length, maxLookups);
  const pending = new Map<number, Promise<ArtistInfo>>();
  for (const [i, { name }] of candidates.entries()) {
    const filling = picks.length >= count;
    if (i >= end || (filling && !GENRES.some(short))) break;
    for (let j = i; j < Math.min(end, i + readAhead); j++) {
      if (pending.has(j)) continue;
      const result = lookup(candidates[j]!.name);
      // Handled when its turn comes; until then, a failure mustn't count as unhandled.
      result.catch(() => {});
      pending.set(j, result);
    }
    const info = await pending.get(i)!;
    pending.delete(i);
    if (!(info.listeners > 0)) continue;
    if (filling && !info.genres.some(short)) continue;
    picks.push({ name, ...info });
    for (const genre of info.genres) perGenre.set(genre, perGenre.get(genre)! + 1);
  }
  return { picks, perGenre };
}

const HEADER = `# The artist catalog, from Last.fm, generated by
# \`pnpm --filter @draft/catalog import:lastfm\`. Rerunning it replaces this file.
#
# - id: a stable lowercase slug. Never change one: lineups and votes refer to it.
# - popularity: Last.fm listener count. Only the order matters, because tiers are assigned
#   by percentile.
# - genres: from the artist's Last.fm tags, most fitting first. Can be empty.
# - deezer: their Deezer artist ID, for samples. Missing when nothing matched them. Fill in
#   the missing ones with \`pnpm --filter @draft/catalog backfill:deezer\`.
# - deezer_check: why the backfill wasn't sure of it (shared-name, no-sample), for an admin.
# - years: when their top tracks on Deezer first came out, most played first. Fill them in
#   with \`pnpm --filter @draft/catalog backfill:years\`.
#
# A full 8-player room needs at least 80 artists (5 tiers x 2 x 8 players); a test enforces it.
`;

/**
 * Most popular first, ties by id: the order tiers are cut in, so the file reads top-down.
 * `users` are the Last.fm users whose libraries it came from, or none for the global chart.
 */
export function catalogToYaml(artists: Artist[], date: string, users: string[] = []): string {
  const sorted = [...artists].sort(
    (a, b) => b.popularity - a.popularity || a.id.localeCompare(b.id),
  );
  const doc = new Document(sorted);
  // `genres: [pop, rock]` on one line keeps each artist to a few lines.
  visit(doc, {
    Seq(_, node, path) {
      if (isPair(path.at(-1))) node.flow = true;
    },
  });
  const body = doc.toString({ lineWidth: 0, flowCollectionPadding: false });
  const source =
    users.length > 0
      ? `from the all-time libraries of these Last.fm users:\n# ${users.join(", ")}`
      : "from the global top-artists chart";
  return `${HEADER}#\n# Imported ${date} ${source}.\n\n${body}`;
}
