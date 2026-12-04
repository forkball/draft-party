// Fills in each artist's Deezer ID in artists.yml, without touching anything else.
//
//   pnpm --filter @draft/catalog backfill:deezer [--all]
//
// Only artists without one are looked up, so it's safe to stop and run again: it saves as it
// goes. --all looks everyone up again, replacing the IDs the file has. No key is needed.
// Review the diff before committing. Artists it wasn't sure of get a `deezer_check`, and admins
// confirm or fix them on /admin/artists.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { isMap, parseDocument } from "yaml";
import { LookupError, matchDeezer, type DeezerMatch } from "../src/deezer.ts";
import { deezerArtistUrl, type DeezerCheck } from "../src/deezer-links.ts";
import { parseCatalog } from "../src/schema.ts";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";

/** MusicBrainz allows one request a second from each client. */
const MUSICBRAINZ_GAP_MS = 1100;
/** Deezer allows 50 requests every 5 seconds. */
const DEEZER_GAP_MS = 120;
/** How many artists to look up between saves. */
const SAVE_EVERY = 20;

/**
 * Spaces requests `gapMs` apart. A 503 or 429 means the service wants fewer, so the request
 * is retried after a pause and the gap grows until requests get through again: MusicBrainz counts requests per IP address, and
 * other clients behind the same address use up some of the allowance.
 */
function spaced(gapMs: number): typeof fetch {
  let gap = gapMs;
  let next = 0;
  const call: typeof fetch = async (input, init) => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gap;
    await sleep(at - now);
    const response = await fetch(input, init);
    if (response.status !== 503 && response.status !== 429) {
      gap = Math.max(gapMs, gap * 0.9);
      return response;
    }
    gap = Math.min(gap * 1.5, gapMs * 5);
    await sleep(gap);
    return call(input, init);
  };
  return call;
}
const musicbrainz = spaced(MUSICBRAINZ_GAP_MS);
const deezer = spaced(DEEZER_GAP_MS);

/** Retries what's worth retrying (rate limits, timeouts, dropped connections), waiting longer each time. */
async function lookUp(name: string): Promise<DeezerMatch> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await matchDeezer(name, { fetchFn: deezer, musicbrainz });
    } catch (error) {
      const retry = !(error instanceof LookupError) || error.retry;
      if (!retry || attempt === 5) throw error;
      await sleep(2 ** attempt * 1000);
    }
  }
}

const { values } = parseArgs({ options: { all: { type: "boolean", default: false } } });

// Edited in place, so the file keeps its comments and layout: only the Deezer lines change.
const doc = parseDocument(await readFile(DEFAULT_CATALOG_PATH, "utf8"));
const artists = parseCatalog(doc.toJS(), DEFAULT_CATALOG_PATH);
const entry = (i: number) => {
  const node = doc.get(i);
  if (!isMap(node)) throw new Error(`entry ${i + 1} isn't an artist`);
  return node;
};
const todo = [...artists.entries()].filter(([, a]) => values.all || a.deezer === undefined);
console.log(`Looking up ${todo.length} of ${artists.length} artists.`);

const save = () =>
  writeFile(DEFAULT_CATALOG_PATH, doc.toString({ lineWidth: 0, flowCollectionPadding: false }));
const toCheck: string[] = [];
for (const [done, [i, artist]] of todo.entries()) {
  const match = await lookUp(artist.name);
  const node = entry(i);
  const check: DeezerCheck | null =
    match.id === null
      ? null
      : match.sharedName
        ? "shared-name"
        : match.preview
          ? null
          : "no-sample";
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
