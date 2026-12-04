// Fills in each artist's Deezer ID in artists.yml, without touching anything else.
//
//   pnpm --filter @draft/catalog backfill:deezer [--all]
//
// Only artists without one are looked up, so it's safe to stop and run again: it saves as it
// goes. --all looks everyone up again, replacing the IDs the file has. No key is needed.
// Review the diff before committing, starting with the names it says to check.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { LookupError, matchDeezer, type DeezerMatch } from "../src/deezer.ts";
import { replaceEntries } from "../src/lastfm.ts";
import { parseCatalog } from "../src/schema.ts";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";
import { parse } from "yaml";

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

const file = await readFile(DEFAULT_CATALOG_PATH, "utf8");
const artists = parseCatalog(parse(file), DEFAULT_CATALOG_PATH);
const todo = artists.filter((a) => values.all || a.deezer === undefined);
console.log(`Looking up ${todo.length} of ${artists.length} artists.`);

const save = () => writeFile(DEFAULT_CATALOG_PATH, replaceEntries(file, artists));
const unmatched: string[] = [];
const noPreview: string[] = [];
const doubts: string[] = [];
for (const [i, artist] of todo.entries()) {
  const match = await lookUp(artist.name);
  if (match.id === null) {
    delete artist.deezer;
    unmatched.push(artist.name);
  } else {
    artist.deezer = match.id;
    if (!match.preview) noPreview.push(`${artist.name} (${match.id})`);
  }
  if (match.doubt) doubts.push(`${artist.name} (${match.id}): ${match.doubt}`);
  process.stderr.write(`\r${i + 1}/${todo.length}`);
  if ((i + 1) % SAVE_EVERY === 0) await save();
}
process.stderr.write("\n");
await save();

const list = (title: string, names: string[]) => {
  if (names.length > 0) console.log(`${title}:\n  ${names.join("\n  ")}`);
};
console.log(`Wrote ${DEFAULT_CATALOG_PATH}.`);
list("No Deezer page found", unmatched);
list("On Deezer, but no sample to play", noPreview);
list("Worth checking on https://www.deezer.com/artist/<id>", doubts);
