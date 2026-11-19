// Regenerates artists.yml from Last.fm's global top-artists chart.
//
//   LASTFM_API_KEY=… pnpm --filter @draft/catalog import:lastfm [count]
//
// count defaults to 100. Review the diff before committing: the chart moves every week.
import { writeFile } from "node:fs/promises";
import { DEFAULT_CATALOG_PATH, YamlCatalogSource } from "../src/yaml-source.ts";
import { buildCatalog, catalogToYaml, fetchTopArtists } from "../src/lastfm.ts";

const apiKey = process.env.LASTFM_API_KEY;
if (!apiKey) {
  console.error("Set LASTFM_API_KEY (get one at https://www.last.fm/api/account/create).");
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

await writeFile(DEFAULT_CATALOG_PATH, catalogToYaml(kept, new Date().toISOString().slice(0, 10)));

const keptIds = new Set(kept.map((a) => a.id));
const dropped = existing.filter((a) => !keptIds.has(a.id)).map((a) => a.name);
console.log(`Wrote ${kept.length} artists to ${DEFAULT_CATALOG_PATH}`);
if (skipped.length > 0) console.log(`Skipped:\n  ${skipped.join("\n  ")}`);
if (dropped.length > 0) console.log(`No longer in the catalog:\n  ${dropped.join("\n  ")}`);
