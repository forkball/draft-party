import { DECADES, type Decade } from "@draft/festival";
import { GENRES, type Genre } from "@draft/festival";
import { slugify } from "./slug.ts";
import { decadesOf } from "./years.ts";

/**
 * Keeps each decade draftable: enough artists in it for a room, spread evenly across the
 * genres that had artists then. An artist is in every decade one of their top tracks came
 * out in (see `years.ts`). Only the Last.fm import uses this.
 */

/** The smallest room each decade has to fill on its own. */
export const DECADE_PLAYERS = 4;
/** Enough for a room of `DECADE_PLAYERS`: 5 tiers x 2 x 4 players. */
export const MIN_PER_DECADE = 5 * 2 * DECADE_PLAYERS;
/**
 * What the import aims for. Above the minimum, because Last.fm's decade tags and the years
 * backfill don't always agree, so a few artists added for a decade land elsewhere.
 */
export const DECADE_TARGET = 48;

/** The first decade with artists in a genre, for the genres that came later than 1960. */
const GENRE_START: Partial<Record<Genre, number>> = {
  electronic: 1970,
  indie: 1980,
  "hip-hop": 1980,
};

/** The genres that had artists in a decade, so a decade is only balanced across those. */
export function genresOfDecade(decade: number): Genre[] {
  return GENRES.filter((genre) => decade >= (GENRE_START[genre] ?? 0));
}

/** The Last.fm tag listeners use for each decade. */
export const DECADE_TAGS: Record<Decade, string> = {
  1960: "60s",
  1970: "70s",
  1980: "80s",
  1990: "90s",
  2000: "00s",
  2010: "2010s",
  2020: "2020s",
};

export interface DecadeArtist {
  name: string;
  genres: readonly Genre[];
  years?: readonly number[];
}

export interface DecadeCandidateInfo {
  listeners: number;
  genres: Genre[];
}

export interface DecadePick extends DecadeCandidateInfo {
  name: string;
  /** The decade it was added for. Its years, once backfilled, may add others. */
  decade: number;
}

export interface DecadeFillOptions {
  /** A decade's candidates, most fitting first: Last.fm's top artists for its tag. */
  candidates: (decade: Decade) => Promise<string[]>;
  /** Looks up one candidate. The caller paces the requests. */
  lookup: (name: string) => Promise<DecadeCandidateInfo>;
  /** Artists to aim for in each decade. Default `DECADE_TARGET`. */
  target?: number;
  /** Give up on a decade after looking up this many candidates. */
  maxLookups?: number;
  /** Skip artists with fewer Last.fm listeners than this. Default 1. */
  minListeners?: number;
}

interface PassedOver {
  name: string;
  slug: string;
  info: DecadeCandidateInfo;
  fitting: Genre[];
}

/** How many artists each decade has, and how many of each genre, from their years. */
export function decadeCounts(
  artists: readonly DecadeArtist[],
): Map<Decade, { total: number; perGenre: Map<Genre, number> }> {
  const counts = new Map(DECADES.map((d) => [d, { total: 0, perGenre: new Map<Genre, number>() }]));
  for (const artist of artists) {
    for (const decade of decadesOf(artist.years ?? [])) {
      const count = counts.get(decade as Decade);
      if (!count) continue;
      count.total++;
      for (const genre of artist.genres) {
        count.perGenre.set(genre, (count.perGenre.get(genre) ?? 0) + 1);
      }
    }
  }
  return counts;
}

/**
 * Picks artists for each decade short of `target`, from its candidates in order. Each genre of
 * the decade should end up with an even share of the target, so a candidate is only taken
 * when one of their genres is still short of its share, or, once every genre has its share,
 * while the decade itself is short. When the candidates run out with the decade still short,
 * because a genre had too few, the ones passed over fill it, the least-represented genre first.
 * Artists already in `artists` (by slug), with no listener count, or with none of the decade's
 * genres are skipped.
 */
export async function fillDecades(
  artists: readonly DecadeArtist[],
  {
    candidates,
    lookup,
    target = DECADE_TARGET,
    maxLookups = 300,
    minListeners = 1,
  }: DecadeFillOptions,
): Promise<DecadePick[]> {
  const counts = decadeCounts(artists);
  const taken = new Set(artists.map((a) => slugify(a.name)));
  const picks: DecadePick[] = [];

  for (const [decade, count] of counts) {
    const genres = genresOfDecade(decade);
    const share = Math.ceil(target / genres.length);
    const shortGenres = () => genres.filter((g) => (count.perGenre.get(g) ?? 0) < share);
    const done = () => count.total >= target && shortGenres().length === 0;
    if (done()) continue;

    let lookups = 0;
    const passedOver: PassedOver[] = [];
    for (const name of await candidates(decade)) {
      if (done() || lookups >= maxLookups) break;
      const slug = slugify(name);
      if (!slug || taken.has(slug)) continue;
      lookups++;
      const info = await lookup(name);
      if (!(info.listeners >= minListeners)) continue;
      const fitting = info.genres.filter((g) => genres.includes(g));
      if (fitting.length === 0) continue;
      const short = shortGenres();
      if (short.length > 0 && !fitting.some((g) => short.includes(g))) {
        passedOver.push({ name, slug, info, fitting });
        continue;
      }
      take(name, slug, info);
    }

    // The candidates ran out first: fill the decade from those passed over, each time the one
    // whose genres have the fewest artists.
    const fewest = (c: PassedOver) => Math.min(...c.fitting.map((g) => count.perGenre.get(g) ?? 0));
    while (count.total < target && passedOver.length > 0) {
      passedOver.sort((a, b) => fewest(a) - fewest(b));
      const next = passedOver.shift()!;
      take(next.name, next.slug, next.info);
    }

    function take(name: string, slug: string, info: DecadeCandidateInfo) {
      taken.add(slug);
      picks.push({ name, decade, ...info });
      count.total++;
      for (const genre of info.genres) {
        count.perGenre.set(genre, (count.perGenre.get(genre) ?? 0) + 1);
      }
    }
  }
  return picks;
}
