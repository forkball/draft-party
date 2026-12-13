// Updates artists.yml from Last.fm, with genres from each artist's top tags.
//
//   pnpm --filter @draft/catalog import:lastfm
//
// Everyone already in the file stays. It adds every artist one of the users in LASTFM_USERS has
// played at least MIN_PLAYS times, all time, who has at least MIN_LISTENERS listeners, then more
// for any decade that's short. Everyone's popularity and genres are looked up again.
//
// It reads LASTFM_API_KEY and LASTFM_USERS from the environment or the repo's .env. Review the
// diff before committing: libraries and Last.fm's numbers move.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parse } from "yaml";
import { z } from "zod";
import { DEEZER_CHECKS, GENRES, type Genre } from "@draft/festival";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";
import type { Artist } from "../src/schema.ts";
import { aggregateLibraries, buildCatalog, catalogToYaml } from "../src/catalog-build.ts";
import {
  fetchLibrary,
  fetchStats,
  fetchTagArtists,
  fetchTopTags,
  popularityOf,
} from "../src/lastfm.ts";
import { isExcluded } from "../src/names.ts";
import { genresFromTags } from "../src/tag-genres.ts";
import { slugify } from "../src/slug.ts";
import { DECADE_TAGS, DECADE_TARGET, fillDecades } from "../src/decade-fill.ts";

/** A new artist needs this many plays from one of the users: someone in the group knows them. */
const MIN_PLAYS = 50;

/**
 * A new artist needs at least this many Last.fm listeners. Tiers are percentiles, so the bottom
 * fifth are always openers: the floor keeps new ones to acts most players would know, not the
 * long tail of the group's libraries. Artists already in the catalog stay whatever their count.
 */
const MIN_LISTENERS = 500_000;

/**
 * A genre filter needs 40 artists for a 4-player room (5 tiers x 2 x 4 players). The import
 * warns below this, so consecutive games in one genre still differ.
 */
const PER_GENRE = 60;

/** How far down each decade tag's artists to look for a decade that's short. */
const DECADE_CANDIDATES = 500;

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
// The Last.fm users whose libraries make the catalog. Kept out of the repo: they're people's
// accounts.
const users = (process.env.LASTFM_USERS ?? "")
  .split(",")
  .map((user) => user.trim())
  .filter(Boolean);
if (users.length === 0) {
  console.error("Set LASTFM_USERS in .env or the environment: Last.fm usernames, comma-separated.");
  process.exit(1);
}

// Unvalidated, beyond what the import reads: it has to run on a file that no longer passes, as
// after a genre is dropped from the list.
const existing = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      popularity: z.number(),
      genres: z.array(z.string()).default([]),
      deezer: z.number().optional(),
      deezer_check: z.enum(DEEZER_CHECKS).optional(),
      years: z.array(z.number()).optional(),
      musicbrainz: z.object({ ids: z.array(z.string()), start: z.number().optional() }).optional(),
    }),
  )
  .parse(parse(await readFile(DEFAULT_CATALOG_PATH, "utf8")));
const unmapped = new Map<string, number>();

interface Info {
  listeners: number;
  popularity: number;
  genres: Genre[];
}

/** Every lookup, by name, so the decade fill doesn't repeat one. */
const looked = new Map<string, Promise<Info>>();
let lookups = 0;

/**
 * An artist's listeners, popularity and genres. Tags are only asked for when `wanted` says the
 * stats are worth it, which saves a request for each candidate under the floor.
 */
function lookUp(name: string, wanted: (listeners: number) => boolean = () => true) {
  let info = looked.get(name);
  if (!info) {
    info = (async () => {
      const stats = await call(() => fetchStats(apiKey!, name));
      const genres = stats.listeners > 0 && wanted(stats.listeners) ? await genresOf(name) : [];
      process.stderr.write(`\rLooked up ${++lookups} artists`);
      return { listeners: stats.listeners, popularity: popularityOf(stats), genres };
    })();
    looked.set(name, info);
  }
  return info;
}

async function genresOf(name: string): Promise<Genre[]> {
  const mapping = genresFromTags(await call(() => fetchTopTags(apiKey!, name)));
  for (const tag of mapping.unmapped) unmapped.set(tag, (unmapped.get(tag) ?? 0) + 1);
  return mapping.genres;
}

const libraries = [];
for (const user of users) {
  const library = await call(() => fetchLibrary(apiKey!, user, fetch, slot));
  console.log(`${user}: ${library.length} artists`);
  libraries.push(library);
}
const inCatalog = new Set(existing.map((a) => slugify(a.name)));
const candidates = aggregateLibraries(libraries).filter(
  (c) => c.plays >= MIN_PLAYS && !inCatalog.has(slugify(c.name)) && !isExcluded(c.name),
);
console.log(
  `${existing.length} artists in the catalog, ${candidates.length} more played ${MIN_PLAYS}+ times by one user`,
);

const [current, found] = await Promise.all([
  Promise.all(existing.map((a) => lookUp(a.name))),
  Promise.all(candidates.map((c) => lookUp(c.name, (listeners) => listeners >= MIN_LISTENERS))),
]);
process.stderr.write("\n");

// An artist Last.fm no longer knows by their name keeps what the file had, to fix by hand.
const unknown: string[] = [];
const staying = existing.map((a, i) => {
  const info = current[i]!;
  if (info.popularity > 0) return { name: a.name, ...info };
  unknown.push(a.name);
  const genres = a.genres.filter((g): g is Genre => (GENRES as readonly string[]).includes(g));
  return { name: a.name, listeners: 0, popularity: a.popularity, genres };
});
const newcomers = candidates
  .map((c, i) => ({ name: c.name, ...found[i]! }))
  .filter((c) => c.listeners >= MIN_LISTENERS);

const genresBySlug = new Map([...staying, ...newcomers].map((a) => [slugify(a.name), a.genres]));
const { artists, skipped } = buildCatalog([...staying, ...newcomers], existing);
for (const artist of artists) artist.genres = genresBySlug.get(slugify(artist.name)) ?? [];

// Artists who stay keep their Deezer ID, whether it needs a check, their years and who they
// are on MusicBrainz; the backfills look up the new ones.
const kept = new Map(existing.map((a) => [a.id, a]));
const keep = (artist: Artist) => {
  const before = kept.get(artist.id);
  artist.deezer = before?.deezer;
  artist.deezer_check = before?.deezer_check;
  artist.years = before?.years;
  artist.musicbrainz = before?.musicbrainz;
};
for (const artist of artists) keep(artist);

// Each decade gets enough artists for a room, spread across its genres, from Last.fm's decade
// tags. Their years come from the years backfill, which decides the decades they end up in.
const before = lookups;
const decadePicks = await fillDecades(artists, {
  candidates: async (decade) =>
    (await call(() => fetchTagArtists(apiKey!, DECADE_TAGS[decade], DECADE_CANDIDATES))).filter(
      (name) => !isExcluded(name),
    ),
  lookup: (name) => lookUp(name),
  minListeners: MIN_LISTENERS,
});
if (lookups > before) process.stderr.write("\n");
const usedIds = new Set(artists.map((a) => a.id));
const decadeGenres = new Map(decadePicks.map((p) => [slugify(p.name), p.genres]));
const added = buildCatalog(
  await Promise.all(
    decadePicks.map(async ({ name }) => ({ name, popularity: (await lookUp(name)).popularity })),
  ),
  existing,
).artists;
for (const artist of added) {
  const slug = artist.id;
  for (let n = 2; usedIds.has(artist.id); n++) artist.id = `${slug}-${n}`;
  usedIds.add(artist.id);
  artist.genres = decadeGenres.get(slugify(artist.name)) ?? [];
  keep(artist);
  artists.push(artist);
}

await writeFile(
  DEFAULT_CATALOG_PATH,
  catalogToYaml(artists, new Date().toISOString().slice(0, 10), users.length),
);

const keptIds = new Set(artists.map((a) => a.id));
const dropped = existing.filter((a) => !keptIds.has(a.id)).map((a) => a.name);
const noGenres = artists.filter((a) => a.genres.length === 0).map((a) => a.name);
console.log(`Wrote ${artists.length} artists to ${DEFAULT_CATALOG_PATH}`);
console.log(
  `New (${newcomers.length}), played ${MIN_PLAYS}+ times with ${MIN_LISTENERS.toLocaleString()}+ listeners:\n  ${newcomers.map((a) => a.name).join("\n  ")}`,
);
const perGenre = GENRES.map(
  (g) => [g, artists.filter((a) => a.genres.includes(g)).length] as const,
);
console.log(`Artists per genre:\n  ${perGenre.map(([g, n]) => `${g}: ${n}`).join("\n  ")}`);
const short = perGenre.filter(([, n]) => n < PER_GENRE).map(([g]) => g);
if (short.length > 0) console.log(`Short of ${PER_GENRE}: ${short.join(", ")}`);
if (unknown.length > 0) {
  console.log(
    `Last.fm doesn't know these names any more, so they kept their old popularity:\n  ${unknown.join("\n  ")}`,
  );
}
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
