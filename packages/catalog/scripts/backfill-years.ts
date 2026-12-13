// Fills in when each artist's top tracks on Deezer first came out, as `years` in artists.yml,
// without touching anything else.
//
//   pnpm --filter @draft/catalog backfill:years [--all | --artist <id>... | --before <year>]
//
// Only artists with a Deezer ID and no years yet are looked up. --all looks everyone up again.
// --artist (repeatable) looks up the artists named, and --before those with a year before the
// one given, as after a fix that finds earlier recordings; the two can be combined. No key is
// needed. It prints each artist's tracks and years to check by eye, then how many artists each
// decade has. Review the diff before committing.
//
// It saves after each artist, so it's safe to stop: run the same command again to pick up where
// it left off, which also retries the artists whose lookup failed. PROGRESS_PATH keeps track.
import { appendFile, readFile, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { isMap, parseDocument, visit } from "yaml";
import { LookupError } from "../src/deezer.ts";
import { parseCatalog } from "../src/schema.ts";
import {
  backfillTargets,
  decadesOf,
  topTrackYears,
  type MusicBrainzArtist,
  type TopTrackYears,
} from "../src/years.ts";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";
import { DEEZER_GAP_MS, parseMusicBrainzGap, spaced } from "../src/spaced.ts";

/**
 * The run's arguments, then the id of each artist it has looked up, so running the same
 * command again skips them. Removed once every artist is done.
 */
const PROGRESS_PATH = new URL("../.backfill-years-progress", import.meta.url);

// A backfill keeps trying through a rate limit rather than skipping the artist.
const musicbrainz = spaced(parseMusicBrainzGap(process.env.MUSICBRAINZ_GAP_MS), {
  retries: Infinity,
});
const deezer = spaced(DEEZER_GAP_MS, { retries: Infinity });

/** Retries what's worth retrying (rate limits, timeouts, dropped connections), waiting longer each time. */
async function lookUp(
  deezerId: number,
  artist: MusicBrainzArtist | undefined,
): Promise<TopTrackYears | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await topTrackYears(deezerId, { fetchFn: deezer, musicbrainz, artist });
    } catch (error) {
      const retry = !(error instanceof LookupError) || error.retry;
      if (!retry || attempt === 5) throw error;
      await sleep(2 ** attempt * 1000);
    }
  }
}

const { values } = parseArgs({
  options: {
    all: { type: "boolean", default: false },
    artist: { type: "string", multiple: true, default: [] },
    before: { type: "string" },
  },
});
const before = values.before === undefined ? undefined : Number(values.before);
if (before !== undefined && !Number.isInteger(before)) {
  throw new Error(`--before takes a year, not ${values.before}.`);
}
if (values.all && (values.artist.length > 0 || before !== undefined)) {
  throw new Error("--all looks everyone up: leave out --artist and --before with it.");
}

// Edited in place, so the file keeps its comments and layout: only the years lines change.
const doc = parseDocument(await readFile(DEFAULT_CATALOG_PATH, "utf8"));
const artists = parseCatalog(doc.toJS(), DEFAULT_CATALOG_PATH);
const entry = (i: number) => {
  const node = doc.get(i);
  if (!isMap(node)) throw new Error(`entry ${i + 1} isn't an artist`);
  return node;
};

// A run with other arguments starts over.
const run = JSON.stringify(values);
const [lastRun, ...lookedUp] = (await readFile(PROGRESS_PATH, "utf8").catch(() => "")).split("\n");
const done = new Set(lastRun === run ? lookedUp : []);
if (lastRun !== run) await writeFile(PROGRESS_PATH, `${run}\n`);
const targets = backfillTargets(artists, { all: values.all, ids: values.artist, before });
const todo = targets.filter((i) => !done.has(artists[i]!.id));
console.log(`Looking up ${todo.length} of ${targets.length} artists.`);

const noPage: string[] = [];
let failed = 0;
for (const [n, i] of todo.entries()) {
  const artist = artists[i]!;
  process.stderr.write(`\r${n + 1}/${todo.length} `);
  // Who they are on MusicBrainz, when an earlier run found them, saves finding them again.
  const known = artist.musicbrainz && {
    ids: artist.musicbrainz.ids,
    start: artist.musicbrainz.start ?? null,
  };
  let found: TopTrackYears | null;
  try {
    found = await lookUp(artist.deezer!, known);
  } catch (error) {
    // As when a service stops answering for minutes: the artist keeps their years, and the
    // next run tries again.
    failed++;
    console.log(`${artist.name}: failed, ${String(error)}`);
    continue;
  }
  const node = entry(i);
  if (found === null) {
    noPage.push(artist.name);
    node.delete("years");
  } else {
    const { tracks, artist: onMusicBrainz } = found;
    // Lists on one line, like genres: `years: [1984, 1986]`.
    const flow = (value: unknown) => {
      const created = doc.createNode(value);
      visit(created, { Seq: (_, seq) => void (seq.flow = true) });
      return created;
    };
    node.set("years", flow(tracks.flatMap((t) => t.year ?? [])));
    // Not when MusicBrainz doesn't have them, so the next run looks again.
    if (onMusicBrainz.ids.length > 0) {
      const { ids, start } = onMusicBrainz;
      node.set("musicbrainz", flow(start === null ? { ids } : { ids, start }));
    }
    const list = tracks.map((t) => `${t.title} (${t.year ?? "?"})`).join("; ");
    console.log(`${artist.name}: ${list || "no tracks"}`);
  }
  await writeFile(
    DEFAULT_CATALOG_PATH,
    doc.toString({ lineWidth: 0, flowCollectionPadding: false }),
  );
  await appendFile(PROGRESS_PATH, `${artist.id}\n`);
}
process.stderr.write("\n");
if (failed > 0) {
  console.log(`The lookup failed for ${failed}. Run the same command again to retry them.`);
} else {
  await rm(PROGRESS_PATH, { force: true });
  console.log("Done.");
}
if (noPage.length > 0) {
  console.log(`Their Deezer page is gone, so no years:\n  ${noPage.join("\n  ")}`);
}

// Read back, so the counts cover the whole catalog and not only this run.
const all = parseCatalog(
  parseDocument(await readFile(DEFAULT_CATALOG_PATH, "utf8")).toJS(),
  DEFAULT_CATALOG_PATH,
);
const anyTrack = new Map<number, number>();
const mostTracks = new Map<number, number>();
for (const { years = [] } of all) {
  for (const decade of decadesOf(years)) anyTrack.set(decade, (anyTrack.get(decade) ?? 0) + 1);
  // The decade most of their top tracks are from, the earlier one on a tie.
  const counts = years.map((y) => y - (y % 10));
  const main = decadesOf(years).sort(
    (a, b) => counts.filter((d) => d === b).length - counts.filter((d) => d === a).length,
  )[0];
  if (main !== undefined) mostTracks.set(main, (mostTracks.get(main) ?? 0) + 1);
}
const withoutYears = all.filter((a) => !a.years?.length).length;
console.log("Artists per decade (with any top track in it / with most of them in it):");
for (const decade of [...anyTrack.keys()].sort((a, b) => a - b)) {
  console.log(`  ${decade}s: ${anyTrack.get(decade)} / ${mostTracks.get(decade) ?? 0}`);
}
console.log(`  no years: ${withoutYears}`);
