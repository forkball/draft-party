import { Document, isPair, visit } from "yaml";
import { z } from "zod";
import { GENRES, type Genre } from "@draft/festival";
import type { Artist } from "./schema.ts";
import { slugify } from "./slug.ts";

/**
 * Builds the catalog from Last.fm: the artists a group of users listen to, or the global
 * top-artists chart, ranked by listener count, with genres from each artist's top tags.
 * Only `scripts/import-lastfm.ts` uses this: the game itself never calls Last.fm.
 */

const API_URL = "https://ws.audioscrobbler.com/2.0/";

/** Last.fm caps a chart page at this many artists. */
const PAGE_SIZE = 500;

/**
 * Now and then Last.fm never answers, and `fetch` would wait for minutes. Giving up sooner
 * lets the caller retry.
 */
const TIMEOUT_MS = 10_000;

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
  // Last.fm reads a "+" in a value as a space even when it comes as %2B, so "Florence + the
  // Machine" would find an empty page of its own. Encoded twice, it gets through.
  const values = Object.entries({ ...params, api_key: apiKey, format: "json" }).map(
    ([key, value]) => [key, value.replaceAll("+", "%2B")],
  );
  url.search = new URLSearchParams(values).toString();
  const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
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

const LibraryPageSchema = z.object({
  topartists: z.object({
    artist: z.array(z.object({ name: z.string(), playcount: z.coerce.number() })),
    "@attr": z.object({ totalPages: z.coerce.number() }),
  }),
});

export interface LibraryArtist {
  name: string;
  /** The user's scrobbles of this artist, all time. */
  playcount: number;
}

/**
 * Every artist a Last.fm user has played, all time, most played first. `pause` runs between
 * pages, so the caller can pace requests.
 */
export async function fetchLibrary(
  apiKey: string,
  user: string,
  fetchFn: typeof fetch = fetch,
  pause: () => Promise<void> = () => Promise.resolve(),
): Promise<LibraryArtist[]> {
  const artists: LibraryArtist[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    if (page > 1) await pause();
    const body = await request(
      apiKey,
      {
        method: "user.gettopartists",
        user,
        period: "overall",
        page: String(page),
        limit: String(PAGE_SIZE),
      },
      fetchFn,
    );
    const { artist, "@attr": attr } = LibraryPageSchema.parse(body).topartists;
    artists.push(...artist);
    pages = attr.totalPages;
  }
  return artists;
}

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
      return { name: NAME_FIXES[name] ?? name, score, users };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

const TagArtistsSchema = z.object({
  topartists: z.object({ artist: z.array(z.object({ name: z.string() })) }),
});

/** The artists Last.fm's listeners tag most with `tag`, such as "80s", most tagged first. */
export async function fetchTagArtists(
  apiKey: string,
  tag: string,
  count: number,
  fetchFn: typeof fetch = fetch,
): Promise<string[]> {
  const names: string[] = [];
  for (let page = 1; names.length < count; page++) {
    const body = await request(
      apiKey,
      {
        method: "tag.gettopartists",
        tag,
        page: String(page),
        limit: String(Math.min(PAGE_SIZE, count)),
      },
      fetchFn,
    );
    const batch = TagArtistsSchema.parse(body).topartists.artist;
    if (batch.length === 0) break;
    names.push(...batch.map((a) => a.name));
  }
  return names.slice(0, count);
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
  // Metal and punk aren't genres of their own here: the group barely plays them.
  metal: ["rock"],
  "heavy metal": ["rock"],
  "nu metal": ["rock"],
  "alternative metal": ["rock"],
  "thrash metal": ["rock"],
  metalcore: ["rock"],
  punk: ["rock"],
  "punk rock": ["rock"],
  "pop punk": ["rock", "pop"],
  emo: ["rock"],
  "post-hardcore": ["rock"],
  folk: ["folk"],
  "folk rock": ["folk", "rock"],
  // Nor is country, so it goes with folk.
  country: ["folk"],
  jazz: ["jazz"],
  "latin pop": ["pop"],
  reggaeton: ["pop"],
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
  "k-pop": ["pop"],
  kpop: ["pop"],
  "alt-pop": ["pop"],
  "c-pop": ["pop"],
  mandopop: ["pop"],
  "city pop": ["pop"],
  "sophisti-pop": ["pop"],
  "adult contemporary": ["pop"],
  "chamber pop": ["indie", "pop"],
  "jangle pop": ["indie"],
  "noise pop": ["indie"],
  "power pop": ["rock", "pop"],
  "soft rock": ["rock"],
  "yacht rock": ["rock"],
  "blues rock": ["rock"],
  "rock n roll": ["rock"],
  "rock and roll": ["rock"],
  rockabilly: ["rock"],
  surf: ["rock"],
  "surf rock": ["rock"],
  "art rock": ["rock"],
  "math rock": ["rock"],
  "noise rock": ["rock"],
  krautrock: ["rock"],
  "southern rock": ["rock"],
  "stoner rock": ["rock"],
  "experimental rock": ["rock"],
  hardcore: ["rock"],
  "gangsta rap": ["hip-hop"],
  "jazz rap": ["hip-hop"],
  "abstract hip hop": ["hip-hop"],
  "experimental hip hop": ["hip-hop"],
  "experimental hip-hop": ["hip-hop"],
  "abstract hip-hop": ["hip-hop"],
  "alternative hip hop": ["hip-hop"],
  "alternative hip-hop": ["hip-hop"],
  "alternative rap": ["hip-hop"],
  "conscious hip hop": ["hip-hop"],
  "underground hip hop": ["hip-hop"],
  "underground rap": ["hip-hop"],
  "west coast rap": ["hip-hop"],
  "east coast rap": ["hip-hop"],
  "southern rap": ["hip-hop"],
  "dirty south": ["hip-hop"],
  "boom bap": ["hip-hop"],
  "g-funk": ["hip-hop"],
  grime: ["hip-hop"],
  drill: ["hip-hop"],
  "uk hip hop": ["hip-hop"],
  plugg: ["hip-hop"],
  pluggnb: ["hip-hop", "rnb"],
  "instrumental hip-hop": ["hip-hop", "electronic"],
  "instrumental hip hop": ["hip-hop", "electronic"],
  "lo-fi hip hop": ["hip-hop", "electronic"],
  chillhop: ["hip-hop", "electronic"],
  // R&B is short for rhythm and blues, and Motown and doo-wop are its roots.
  blues: ["rnb"],
  motown: ["rnb"],
  "doo wop": ["rnb"],
  "doo-wop": ["rnb"],
  "quiet storm": ["rnb"],
  "new jack swing": ["rnb"],
  chillout: ["electronic"],
  "uk garage": ["electronic"],
  "future garage": ["electronic"],
  synthwave: ["electronic"],
  vaporwave: ["electronic"],
  breakbeat: ["electronic"],
  jungle: ["electronic"],
  footwork: ["electronic"],
  glitch: ["electronic"],
  "big beat": ["electronic"],
  "future bass": ["electronic"],
  "deep house": ["electronic"],
  "tech house": ["electronic"],
  "electro house": ["electronic"],
  "progressive house": ["electronic"],
  trance: ["electronic"],
  "nu disco": ["electronic"],
  "italo disco": ["electronic"],
  // Folk here takes in its neighbours, as "folk & acoustic" playlists do.
  "singer-songwriter": ["folk"],
  "singer songwriter": ["folk"],
  acoustic: ["folk"],
  americana: ["folk"],
  "alt-country": ["folk"],
  "alternative country": ["folk"],
  bluegrass: ["folk"],
  "folk pop": ["folk", "pop"],
  "freak folk": ["folk"],
  "chamber folk": ["folk"],
  "vocal jazz": ["jazz"],
  swing: ["jazz"],
  "big band": ["jazz"],
  "jazz fusion": ["jazz"],
  fusion: ["jazz"],
  "smooth jazz": ["jazz"],
  "contemporary jazz": ["jazz"],
  "nu jazz": ["jazz"],
  "acid jazz": ["jazz"],
  "jazz funk": ["jazz"],
  "soul jazz": ["jazz"],
  "spiritual jazz": ["jazz"],
  "free jazz": ["jazz"],
  "avant-garde jazz": ["jazz"],
  bebop: ["jazz"],
  "hard bop": ["jazz"],
  "cool jazz": ["jazz"],
  "modal jazz": ["jazz"],
  "post-bop": ["jazz"],
  "latin jazz": ["jazz"],
  "bossa nova": ["jazz"],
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

export interface CatalogBuild {
  artists: Artist[];
  /** Chart entries left out, with why, for the person running the import to check. */
  skipped: string[];
}

/**
 * Names the import never takes, though the group listens to them: things that aren't a
 * performer a lineup could book, such as a cartoon's soundtrack, and artists players can't
 * hear, whose Deezer page has no tracks. Matched by slug.
 */
export const EXCLUDED_NAMES: readonly string[] = [
  "Over The Garden Wall",
  // Colin Vearncombe ("Wonderful Life"): his Deezer page has no tracks, so no sample or years.
  "Black",
];
const EXCLUDED_SLUGS: ReadonlySet<string> = new Set(EXCLUDED_NAMES.map(slugify));

/** Whether the import leaves this name out (see `EXCLUDED_NAMES`). */
export function isExcluded(name: string): boolean {
  return EXCLUDED_SLUGS.has(slugify(name));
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
    artists.push({ id, name: NAME_FIXES[name] ?? name, popularity: listeners, genres: [] });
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
