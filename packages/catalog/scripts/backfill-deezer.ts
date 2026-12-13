// Fills in each artist's Deezer ID in artists.yml, without touching anything else.
//
//   pnpm --filter @draft/catalog backfill:deezer [--all]
//
// Only artists without one are looked up, so it's safe to stop and run again: it saves as it
// goes. --all looks everyone up again, replacing the IDs the file has. No key is needed.
// Review the diff before committing. Artists it wasn't sure of get a `deezer_check`, and admins
// confirm or fix them on /admin/artists.
import { parseArgs } from "node:util";
import { deezerArtistUrl } from "@draft/festival";
import { backfillFetches, openCatalogFile, retrying } from "../src/backfill.ts";
import { checkOf, matchDeezer } from "../src/deezer.ts";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";

/** How many artists to look up between saves. */
const SAVE_EVERY = 20;

const { musicbrainz, deezer } = backfillFetches();
const lookUp = (name: string) =>
  retrying(() => matchDeezer(name, { fetchFn: deezer, musicbrainz }));

const { values } = parseArgs({ options: { all: { type: "boolean", default: false } } });

// Only the Deezer lines change.
const { artists, entry, save } = await openCatalogFile(DEFAULT_CATALOG_PATH);
const todo = [...artists.entries()].filter(([, a]) => values.all || a.deezer === undefined);
console.log(`Looking up ${todo.length} of ${artists.length} artists.`);

const toCheck: string[] = [];
for (const [done, [i, artist]] of todo.entries()) {
  const match = await lookUp(artist.name);
  const node = entry(i);
  const check = checkOf(match);
  // Years from another Deezer page are another artist's, and so may be who they are on
  // MusicBrainz, found by the page's name: the years backfill looks them up again.
  if ((match.id ?? undefined) !== artist.deezer) {
    node.delete("years");
    node.delete("musicbrainz");
  }
  if (match.id === null) node.delete("deezer");
  else node.set("deezer", match.id);
  if (check) node.set("deezer_check", check);
  else node.delete("deezer_check");
  if (match.id === null) toCheck.push(`${artist.name}: no Deezer page found`);
  else if (check) toCheck.push(`${artist.name}: ${check}, ${deezerArtistUrl(match.id)}`);
  process.stderr.write(`\r${done + 1}/${todo.length}`);
  if ((done + 1) % SAVE_EVERY === 0) await save();
}
process.stderr.write("\n");
await save();

console.log(`Wrote ${DEFAULT_CATALOG_PATH}.`);
if (toCheck.length > 0) {
  // Once deployed, admins see the same list on /admin/artists, under "Deezer pages to check".
  console.log(`For an admin to check:\n  ${toCheck.join("\n  ")}`);
}
