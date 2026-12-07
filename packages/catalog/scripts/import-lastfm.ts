// Regenerates artists.yml from Last.fm, with genres from each artist's top tags.
//
//   pnpm --filter @draft/catalog import:lastfm [count] [--chart]
//
// By default the catalog is what the users in USERS listen to, all time: the top `count` of
// their combined libraries, then more for any genre that's short. --chart takes the top
// `count` of Last.fm's global chart instead.
//
// It reads LASTFM_API_KEY from the environment or the repo's .env.
//
// count defaults to 200. Review the diff before committing: libraries and the chart move.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import type { Artist } from "../src/schema.ts";
import { parse } from "yaml";
import { z } from "zod";
import { DEEZER_CHECKS } from "@draft/festival";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";
import {
  aggregateLibraries,
  buildCatalog,
  catalogToYaml,
  pickFromLibraries,
} from "../src/catalog-build.ts";
import {
  fetchLibrary,
  fetchListeners,
  fetchTagArtists,
  fetchTopArtists,
  fetchTopTags,
} from "../src/lastfm.ts";
import { FIXED_NAMES, isExcluded } from "../src/names.ts";
import { genresFromTags } from "../src/tag-genres.ts";
import { slugify } from "../src/slug.ts";
import { DECADE_TAGS, DECADE_TARGET, fillDecades } from "../src/decade-fill.ts";
import { GENRES, type Genre } from "@draft/festival";

/** The Last.fm users whose libraries make the catalog. Each counts equally. */
const USERS = ["tmwyw8ing4", "le-michael", "mayakschultz", "Amontanooo"];

/**
 * Artists each genre should have. A genre filter needs 40 for a 4-player room (5 tiers x 2 x
 * 4 players); the rest is so consecutive games in one genre differ.
 */
const PER_GENRE = 60;

/** How far down each decade tag's artists to look for a decade that's short. */
const DECADE_CANDIDATES = 500;

/** How far down the combined ranking to look for artists in short genres. */
const MAX_LOOKUPS = 1500;

/** How many lookups run at once, so waiting for answers doesn't slow the requests down. */
const READ_AHEAD = 8;

// Last.fm's terms ask for no more than 5 requests a second; stay under it by starting one
// every 250ms, however many are waiting for an answer.
const REQUEST_GAP_MS = 250;
let nextSlot = 0;

/** Waits for the next free request slot. */
async function slot(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + REQUEST_GAP_MS;
  await sleep(at - now);
}

/**
 * Runs a request in the next slot. A long import makes thousands, so it retries one that
 * fails rather than throw the rest away, waiting longer each time (2, 4, 8 and 16 seconds),
 * long enough for a dropped connection to come back.
 */
async function call<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    await slot();
    try {
      return await fn();
    } catch (error) {
      if (attempt === 5) throw error;
      await sleep(2 ** attempt * 1000);
    }
  }
}

const apiKey = process.env.LASTFM_API_KEY;
if (!apiKey) {
  console.error(
    "Set LASTFM_API_KEY in .env or the environment (get one at https://www.last.fm/api/account/create).",
  );
  process.exit(1);
}

const { values, positionals } = parseArgs({
  options: { chart: { type: "boolean", default: false } },
  allowPositionals: true,
});

const count = Number(positionals[0] ?? 200);
if (!Number.isInteger(count) || count < 60) {
  console.error("count must be a whole number of at least 60.");
  process.exit(1);
}

// Only ids, names, Deezer IDs and years, unvalidated: the import has to run on a file that no longer
// passes, as after a genre is dropped from the list.
const existing = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      deezer: z.number().optional(),
      deezer_check: z.enum(DEEZER_CHECKS).optional(),
      years: z.array(z.number()).optional(),
    }),
  )
  .parse(parse(await readFile(DEFAULT_CATALOG_PATH, "utf8")));
const unmapped = new Map<string, number>();

/** An artist's listener count and genres. */
async function lookUp(name: string) {
  const [listeners, genres] = await Promise.all([
    call(() => fetchListeners(apiKey!, name)),
    genresOf(name),
  ]);
  return { listeners, genres };
}

async function genresOf(name: string): Promise<Genre[]> {
  const mapping = genresFromTags(await call(() => fetchTopTags(apiKey!, name)));
  for (const tag of mapping.unmapped) unmapped.set(tag, (unmapped.get(tag) ?? 0) + 1);
  return mapping.genres;
}

async function fromLibraries(): Promise<{ artists: Artist[]; skipped: string[] }> {
  const libraries = [];
  for (const user of USERS) {
    const library = await call(() => fetchLibrary(apiKey!, user, fetch, slot));
    console.log(`${user}: ${library.length} artists`);
    libraries.push(library);
  }
  // Left out before picking, so they don't count toward a genre's artists.
  const candidates = aggregateLibraries(libraries).filter((c) => !isExcluded(c.name));

  let lookups = 0;
  const { picks, perGenre } = await pickFromLibraries(candidates, {
    count,
    perGenre: PER_GENRE,
    maxLookups: MAX_LOOKUPS,
    readAhead: READ_AHEAD,
    async lookup(name) {
      const info = await lookUp(name);
      process.stderr.write(`\rLooked up ${++lookups} of ${candidates.length} artists`);
      return info;
    },
  });
  process.stderr.write("\n");

  console.log(
    `Artists per genre:\n  ${GENRES.map((g) => `${g}: ${perGenre.get(g)}`).join("\n  ")}`,
  );
  const short = GENRES.filter((g) => perGenre.get(g)! < PER_GENRE);
  if (short.length > 0) {
    console.log(`Short of ${PER_GENRE} after ${lookups} lookups: ${short.join(", ")}`);
  }

  const genres = new Map(picks.map((p) => [slugify(p.name), p.genres]));
  const { artists, skipped } = buildCatalog(
    picks.map(({ name, listeners }) => ({ name, listeners })),
    existing,
  );
  for (const artist of artists) artist.genres = genres.get(slugify(artist.name)) ?? [];
  return { artists, skipped };
}

async function fromChart(): Promise<{ artists: Artist[]; skipped: string[] }> {
  // Fetch a few extra, so skipped entries don't leave the catalog short.
  const chart = await call(() => fetchTopArtists(apiKey!, count + 20));
  const build = buildCatalog(chart, existing);
  const artists = build.artists.slice(0, count);

  // The chart counted a misspelling's listeners; the corrected name can have more.
  for (const artist of artists) {
    if (!FIXED_NAMES.has(artist.name)) continue;
    const listeners = await call(() => fetchListeners(apiKey!, artist.name));
    console.log(
      `${artist.name}: ${artist.popularity} listeners on the chart, ${listeners} by name`,
    );
    artist.popularity = Math.max(artist.popularity, listeners);
  }

  let tagged = 0;
  await Promise.all(
    artists.map(async (artist) => {
      artist.genres = await genresOf(artist.name);
      process.stderr.write(`\rTags: ${++tagged}/${artists.length}`);
    }),
  );
  process.stderr.write("\n");
  return { artists, skipped: build.skipped };
}

const { artists, skipped } = values.chart ? await fromChart() : await fromLibraries();

// Artists who stay keep their Deezer ID, whether it needs a check, and their years; the
// backfills look up the new ones.
const kept = new Map(existing.map((a) => [a.id, a]));
for (const artist of artists) {
  artist.deezer = kept.get(artist.id)?.deezer;
  artist.deezer_check = kept.get(artist.id)?.deezer_check;
  artist.years = kept.get(artist.id)?.years;
}

// Each decade gets enough artists for a room, spread across its genres, from Last.fm's decade
// tags. Their years come from the years backfill, which decides the decades they end up in.
let decadeLookups = 0;
const decadePicks = await fillDecades(artists, {
  candidates: async (decade) =>
    (await call(() => fetchTagArtists(apiKey!, DECADE_TAGS[decade], DECADE_CANDIDATES))).filter(
      (name) => !isExcluded(name),
    ),
  async lookup(name) {
    process.stderr.write(`\rDecades: looked up ${++decadeLookups} artists`);
    return lookUp(name);
  },
});
if (decadeLookups > 0) process.stderr.write("\n");
const usedIds = new Set(artists.map((a) => a.id));
const decadeGenres = new Map(decadePicks.map((p) => [slugify(p.name), p.genres]));
const added = buildCatalog(
  decadePicks.map(({ name, listeners }) => ({ name, listeners })),
  existing,
).artists;
for (const artist of added) {
  const slug = artist.id;
  for (let n = 2; usedIds.has(artist.id); n++) artist.id = `${slug}-${n}`;
  usedIds.add(artist.id);
  artist.genres = decadeGenres.get(slugify(artist.name)) ?? [];
  artist.deezer = kept.get(artist.id)?.deezer;
  artist.deezer_check = kept.get(artist.id)?.deezer_check;
  artist.years = kept.get(artist.id)?.years;
  artists.push(artist);
}

await writeFile(
  DEFAULT_CATALOG_PATH,
  catalogToYaml(artists, new Date().toISOString().slice(0, 10), values.chart ? [] : USERS),
);

const keptIds = new Set(artists.map((a) => a.id));
const dropped = existing.filter((a) => !keptIds.has(a.id)).map((a) => a.name);
const noGenres = artists.filter((a) => a.genres.length === 0).map((a) => a.name);
console.log(`Wrote ${artists.length} artists to ${DEFAULT_CATALOG_PATH}`);
if (skipped.length > 0) console.log(`Skipped:\n  ${skipped.join("\n  ")}`);
if (dropped.length > 0) console.log(`No longer in the catalog:\n  ${dropped.join("\n  ")}`);
if (noGenres.length > 0) console.log(`No genres found:\n  ${noGenres.join("\n  ")}`);
if (decadePicks.length > 0) {
  const lines = [...new Set(decadePicks.map((p) => p.decade))].map(
    (decade) =>
      `${decade}s: ${decadePicks
        .filter((p) => p.decade === decade)
        .map((p) => p.name)
        .join(", ")}`,
  );
  console.log(
    `Added for short decades (aiming for ${DECADE_TARGET} each):\n  ${lines.join("\n  ")}`,
  );
}
const noYears = artists.filter((a) => a.years === undefined).length;
if (noYears > 0) {
  console.log(
    `${noYears} artists have no years yet: run \`pnpm --filter @draft/catalog backfill:years\` after the Deezer backfill, then check the decades it prints.`,
  );
}
const noDeezer = artists.filter((a) => a.deezer === undefined).length;
if (noDeezer > 0) {
  console.log(
    `${noDeezer} artists have no Deezer ID yet: run \`pnpm --filter @draft/catalog backfill:deezer\`.`,
  );
}
const commonUnmapped = [...unmapped].sort((a, b) => b[1] - a[1]).slice(0, 30);
if (commonUnmapped.length > 0) {
  console.log(
    `Most common tags with no genre, among the artists looked up (tag: artists):\n  ${commonUnmapped.map(([t, n]) => `${t}: ${n}`).join("\n  ")}`,
  );
}
