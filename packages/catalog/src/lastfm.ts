import { Document, isPair, visit } from "yaml";
import { z } from "zod";
import type { Genre } from "./genres.ts";
import type { Artist } from "./schema.ts";

/**
 * Builds the catalog from Last.fm's global top-artists chart, ranked by listener count, with
 * genres from each artist's top tags. Only `scripts/import-lastfm.ts` uses this: the game
 * itself never calls Last.fm.
 */

const API_URL = "https://ws.audioscrobbler.com/2.0/";

/** Last.fm caps a chart page at this many artists. */
const PAGE_SIZE = 500;

/** Last.fm's error code for an artist it doesn't know. */
const ARTIST_NOT_FOUND = 6;

const ErrorSchema = z.object({ error: z.number(), message: z.string() });

export class LastfmError extends Error {
  override name = "LastfmError";
  readonly code: number;

  constructor(code: number, message: string) {
    super(`Last.fm error ${code}: ${message}`);
    this.code = code;
  }
}

async function request(
  apiKey: string,
  params: Record<string, string>,
  fetchFn: typeof fetch,
): Promise<unknown> {
  const url = new URL(API_URL);
  url.search = new URLSearchParams({ ...params, api_key: apiKey, format: "json" }).toString();
  const response = await fetchFn(url);
  const body: unknown = await response.json().catch(() => undefined);
  const error = ErrorSchema.safeParse(body);
  if (error.success) throw new LastfmError(error.data.error, error.data.message);
  if (!response.ok) throw new Error(`Last.fm responded ${response.status}`);
  return body;
}

const ChartPageSchema = z.object({
  artists: z.object({
    artist: z.array(
      z.object({
        name: z.string(),
        // Last.fm sends numbers as strings.
        listeners: z.coerce.number(),
      }),
    ),
  }),
});

export interface ChartArtist {
  name: string;
  listeners: number;
}

/** Fetches the top `count` artists of the chart, most listeners first. */
export async function fetchTopArtists(
  apiKey: string,
  count: number,
  fetchFn: typeof fetch = fetch,
): Promise<ChartArtist[]> {
  const artists: ChartArtist[] = [];
  for (let page = 1; artists.length < count; page++) {
    const body = await request(
      apiKey,
      {
        method: "chart.gettopartists",
        page: String(page),
        limit: String(Math.min(PAGE_SIZE, count)),
      },
      fetchFn,
    );
    const batch = ChartPageSchema.parse(body).artists.artist;
    if (batch.length === 0) break;
    artists.push(...batch);
  }
  return artists.slice(0, count);
}

const ArtistInfoSchema = z.object({
  artist: z.object({ stats: z.object({ listeners: z.coerce.number() }) }),
});

/** An artist's listener count under exactly this name, or 0 if Last.fm doesn't know it. */
export async function fetchListeners(
  apiKey: string,
  artist: string,
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  try {
    // No autocorrect: it could send the name back to the spelling being fixed.
    const body = await request(apiKey, { method: "artist.getinfo", artist }, fetchFn);
    return ArtistInfoSchema.parse(body).artist.stats.listeners;
  } catch (error) {
    if (error instanceof LastfmError && error.code === ARTIST_NOT_FOUND) return 0;
    throw error;
  }
}

const TopTagsSchema = z.object({
  toptags: z.object({
    // An artist with no tags gets an empty list, or no `tag` at all.
    tag: z.array(z.object({ name: z.string(), count: z.coerce.number() })).default([]),
  }),
});

export interface Tag {
  name: string;
  /** How often listeners use it for this artist, scaled so the top tag is 100. */
  count: number;
}

/** An artist's tags, most used first. Empty for an artist Last.fm doesn't know. */
export async function fetchTopTags(
  apiKey: string,
  artist: string,
  fetchFn: typeof fetch = fetch,
): Promise<Tag[]> {
  try {
    const body = await request(apiKey, { method: "artist.gettoptags", artist }, fetchFn);
    return TopTagsSchema.parse(body).toptags.tag;
  } catch (error) {
    if (error instanceof LastfmError && error.code === ARTIST_NOT_FOUND) return [];
    throw error;
  }
}

/**
 * Which genres each Last.fm tag means, keyed by the lowercase tag. Tags that aren't genres
 * ("seen live", "female vocalists", "80s") are left out on purpose. The import lists the
 * common unmapped ones, so this can grow when a genre is missing.
 */
const TAG_GENRES: Record<string, Genre[]> = {
  pop: ["pop"],
  "dance-pop": ["pop"],
  "dance pop": ["pop"],
  "teen pop": ["pop"],
  "art pop": ["pop"],
  "pop rock": ["pop", "rock"],
  electropop: ["pop", "electronic"],
  synthpop: ["pop", "electronic"],
  "synth-pop": ["pop", "electronic"],
  hyperpop: ["pop", "electronic"],
  "indie pop": ["indie", "pop"],
  "bedroom pop": ["indie", "pop"],
  "dream pop": ["indie"],
  rock: ["rock"],
  alternative: ["rock"],
  "alternative rock": ["rock"],
  "classic rock": ["rock"],
  "hard rock": ["rock"],
  "psychedelic rock": ["rock"],
  psychedelic: ["rock"],
  "progressive rock": ["rock"],
  "garage rock": ["rock"],
  "post-punk": ["rock"],
  "new wave": ["rock"],
  britpop: ["rock"],
  grunge: ["rock"],
  "post-rock": ["rock"],
  shoegaze: ["indie", "rock"],
  indie: ["indie"],
  "indie rock": ["indie", "rock"],
  "indie folk": ["indie", "folk"],
  "lo-fi": ["indie"],
  "hip-hop": ["hip-hop"],
  "hip hop": ["hip-hop"],
  rap: ["hip-hop"],
  trap: ["hip-hop"],
  "cloud rap": ["hip-hop"],
  "emo rap": ["hip-hop"],
  rnb: ["rnb"],
  "r&b": ["rnb"],
  "rhythm and blues": ["rnb"],
  "contemporary r&b": ["rnb"],
  "alternative rnb": ["rnb"],
  "alternative r&b": ["rnb"],
  soul: ["rnb"],
  "neo-soul": ["rnb"],
  "neo soul": ["rnb"],
  electronic: ["electronic"],
  electronica: ["electronic"],
  electro: ["electronic"],
  dance: ["electronic"],
  edm: ["electronic"],
  house: ["electronic"],
  "french house": ["electronic"],
  techno: ["electronic"],
  idm: ["electronic"],
  ambient: ["electronic"],
  "trip-hop": ["electronic"],
  "trip hop": ["electronic"],
  downtempo: ["electronic"],
  dubstep: ["electronic"],
  "drum and bass": ["electronic"],
  metal: ["metal"],
  "heavy metal": ["metal"],
  "nu metal": ["metal"],
  "alternative metal": ["metal"],
  "thrash metal": ["metal"],
  metalcore: ["metal"],
  punk: ["punk"],
  "punk rock": ["punk"],
  "pop punk": ["punk"],
  emo: ["punk"],
  "post-hardcore": ["punk"],
  folk: ["folk"],
  "folk rock": ["folk", "rock"],
  country: ["country"],
  jazz: ["jazz"],
  latin: ["latin"],
  "latin pop": ["latin", "pop"],
  reggaeton: ["latin"],
  "synth pop": ["pop", "electronic"],
  "j-pop": ["pop"],
  disco: ["pop"],
  "glam rock": ["rock"],
  slowcore: ["indie"],
  chillwave: ["indie", "electronic"],
  indietronica: ["indie", "electronic"],
  "underground hip-hop": ["hip-hop"],
  rage: ["hip-hop"],
  digicore: ["electronic"],
  "2-step": ["electronic"],
  funk: ["rnb"],
  "k-pop": ["k-pop", "pop"],
  kpop: ["k-pop", "pop"],
};

/**
 * Tags used less than this (on Last.fm's 0–100 scale) are a minority view, like the one
 * person who tagged Coldplay "jazz".
 */
export const MIN_TAG_COUNT = 20;

/** An artist gets at most this many genres, so each one says something. */
export const MAX_GENRES = 3;

export interface TagMapping {
  genres: Genre[];
  /** Tags used often enough that didn't map to a genre, to review the mapping. */
  unmapped: string[];
}

/** Maps an artist's top tags to genres, most used first. */
export function genresFromTags(tags: Tag[]): TagMapping {
  const genres: Genre[] = [];
  const unmapped: string[] = [];
  for (const tag of tags) {
    if (tag.count < MIN_TAG_COUNT) continue;
    const name = tag.name.trim().toLowerCase();
    const mapped = TAG_GENRES[name];
    if (!mapped) {
      unmapped.push(name);
      continue;
    }
    for (const genre of mapped) {
      if (genres.length < MAX_GENRES && !genres.includes(genre)) genres.push(genre);
    }
  }
  return { genres, unmapped };
}

/** `Fred again..` → `fred-again`, `Björk` → `bjork`. Empty when nothing Latin is left. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface CatalogBuild {
  artists: Artist[];
  /** Chart entries left out, with why, for the person running the import to check. */
  skipped: string[];
}

/**
 * Spellings Last.fm keeps as a separate artist, and the name to show instead. Only needed
 * when the odd spelling is the one that tops the chart: otherwise merging keeps the other.
 */
const NAME_FIXES: Record<string, string> = {
  "JAŸ-Z": "JAY-Z",
};

/** Corrected names, whose listener count the import looks up, because the chart has another spelling's. */
export const FIXED_NAMES: ReadonlySet<string> = new Set(Object.values(NAME_FIXES));

/**
 * Turns chart entries into catalog entries, popularity = listeners.
 *
 * Names with the same slug are one artist under different spellings (`JAY-Z` and `JAŸ-Z`,
 * `Beyonce` and `Beyoncé`): the one with the most listeners stays. Their listeners overlap,
 * so they aren't added up. An artist already in `existing` under a name with the same slug
 * keeps its id, because lineups and votes refer to it.
 */
export function buildCatalog(chart: ChartArtist[], existing: Artist[] = []): CatalogBuild {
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
    artists.push({ id, name: NAME_FIXES[name] ?? name, popularity: listeners, genres: [] });
  }

  return { artists, skipped };
}

const HEADER = `# The artist catalog: Last.fm's global top-artists chart, generated by
# \`pnpm --filter @draft/catalog import:lastfm\`. Rerunning it replaces this file.
#
# - id: a stable lowercase slug. Never change one: lineups and votes refer to it.
# - popularity: Last.fm listener count. Only the order matters, because tiers are assigned
#   by percentile.
# - genres: from the artist's Last.fm tags, most fitting first. Can be empty.
#
# A 4-player room needs at least 40 artists (5 tiers x 2 x 4 players); a test enforces it.
`;

/** Most popular first, ties by id: the order tiers are cut in, so the file reads top-down. */
export function catalogToYaml(artists: Artist[], date: string): string {
  const sorted = [...artists].sort(
    (a, b) => b.popularity - a.popularity || a.id.localeCompare(b.id),
  );
  const doc = new Document(sorted);
  // `genres: [pop, rock]` on one line keeps each artist to four lines.
  visit(doc, {
    Seq(_, node, path) {
      if (isPair(path.at(-1))) node.flow = true;
    },
  });
  const body = doc.toString({ lineWidth: 0 });
  return `${HEADER}#\n# Imported ${date}.\n\n${body}`;
}
