// Regenerates artists.yml from Last.fm's global top-artists chart, with genres from each
// artist's top tags.
//
//   pnpm --filter @draft/catalog import:lastfm [count]
//
// It reads LASTFM_API_KEY from the environment or the repo's .env.
//
// count defaults to 100. Review the diff before committing: the chart moves every week.
import { writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { DEFAULT_CATALOG_PATH, YamlCatalogSource } from "../src/yaml-source.ts";
import {
  buildCatalog,
  catalogToYaml,
  FIXED_NAMES,
  fetchListeners,
  fetchTopArtists,
  fetchTopTags,
  genresFromTags,
} from "../src/lastfm.ts";

// Last.fm's terms ask for no more than 5 requests a second; stay under it.
const REQUEST_GAP_MS = 250;

const apiKey = process.env.LASTFM_API_KEY;
if (!apiKey) {
  console.error(
    "Set LASTFM_API_KEY in .env or the environment (get one at https://www.last.fm/api/account/create).",
  );
  process.exit(1);
}

const count = Number(process.argv[2] ?? 100);
if (!Number.isInteger(count) || count < 60) {
  console.error("count must be a whole number of at least 60.");
  process.exit(1);
}

const existing = await new YamlCatalogSource(DEFAULT_CATALOG_PATH).getArtists();
// Fetch a few extra, so skipped entries don't leave the catalog short.
const chart = await fetchTopArtists(apiKey, count + 20);
const { artists, skipped } = buildCatalog(chart, existing);
const kept = artists.slice(0, count);

// The chart counted a misspelling's listeners; the corrected name can have more.
for (const artist of kept) {
  if (!FIXED_NAMES.has(artist.name)) continue;
  const listeners = await fetchListeners(apiKey, artist.name);
  console.log(`${artist.name}: ${artist.popularity} listeners on the chart, ${listeners} by name`);
  artist.popularity = Math.max(artist.popularity, listeners);
  await sleep(REQUEST_GAP_MS);
}

const unmapped = new Map<string, number>();
const noGenres: string[] = [];
for (const [i, artist] of kept.entries()) {
  process.stderr.write(`\rTags: ${i + 1}/${kept.length}`);
  const mapping = genresFromTags(await fetchTopTags(apiKey, artist.name));
  artist.genres = mapping.genres;
  if (mapping.genres.length === 0) noGenres.push(artist.name);
  for (const tag of mapping.unmapped) unmapped.set(tag, (unmapped.get(tag) ?? 0) + 1);
  await sleep(REQUEST_GAP_MS);
}
process.stderr.write("\n");

await writeFile(DEFAULT_CATALOG_PATH, catalogToYaml(kept, new Date().toISOString().slice(0, 10)));

const keptIds = new Set(kept.map((a) => a.id));
const dropped = existing.filter((a) => !keptIds.has(a.id)).map((a) => a.name);
console.log(`Wrote ${kept.length} artists to ${DEFAULT_CATALOG_PATH}`);
if (skipped.length > 0) console.log(`Skipped:\n  ${skipped.join("\n  ")}`);
if (dropped.length > 0) console.log(`No longer in the catalog:\n  ${dropped.join("\n  ")}`);
if (noGenres.length > 0) console.log(`No genres found:\n  ${noGenres.join("\n  ")}`);
const commonUnmapped = [...unmapped].sort((a, b) => b[1] - a[1]).slice(0, 30);
if (commonUnmapped.length > 0) {
  console.log(
    `Most common tags with no genre (tag: artists):\n  ${commonUnmapped.map(([t, n]) => `${t}: ${n}`).join("\n  ")}`,
  );
}
