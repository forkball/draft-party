// Fills in when each artist's top tracks on Deezer first came out, as `years` in artists.yml,
// without touching anything else.
//
//   pnpm --filter @draft/catalog backfill:years [--all | --artist <id>... | --before <year>]
//
// Only artists with a Deezer ID and no years yet are looked up, so it's safe to stop and run
// again: it saves as it goes. --all looks everyone up again. --artist (repeatable) looks up
// the artists named, and --before those with a year before the one given, as after a fix
// that finds earlier recordings; the two can be combined. No key is needed. It prints each
// artist's tracks and years to check by eye, then how many artists each decade has. Review the
// diff before committing.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { isMap, parseDocument } from "yaml";
import { LookupError } from "../src/deezer.ts";
import { parseCatalog } from "../src/schema.ts";
import { backfillTargets, decadesOf, topTrackYears, type TopTrack } from "../src/years.ts";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";
import { DEEZER_GAP_MS, MUSICBRAINZ_GAP_MS, spaced } from "./spaced.ts";

/** How many artists to look up between saves. */
const SAVE_EVERY = 20;

const musicbrainz = spaced(MUSICBRAINZ_GAP_MS);
const deezer = spaced(DEEZER_GAP_MS);

/** Retries what's worth retrying (rate limits, timeouts, dropped connections), waiting longer each time. */
async function lookUp(deezerId: number): Promise<TopTrack[] | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await topTrackYears(deezerId, { fetchFn: deezer, musicbrainz });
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
const todo = backfillTargets(artists, { all: values.all, ids: values.artist, before }).map(
  (i) => [i, artists[i]!] as const,
);
console.log(`Looking up ${todo.length} of ${artists.length} artists.`);

const save = () =>
  writeFile(DEFAULT_CATALOG_PATH, doc.toString({ lineWidth: 0, flowCollectionPadding: false }));
// Stopped partway, as a session's time limit stops it, it keeps what it has looked up.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void save().then(() => process.exit(1));
  });
}
const noPage: string[] = [];
// Those the lookup gave up on, when a service stops answering for minutes, to try again later
// rather than lose the run.
const failed: string[] = [];
for (const [done, [i, artist]] of todo.entries()) {
  const tracks = await lookUp(artist.deezer!).catch((error: unknown) => {
    failed.push(artist.id);
    console.log(`${artist.name}: failed, ${String(error)}`);
    return undefined;
  });
  const node = entry(i);
  if (tracks === undefined) {
    // Keeps the years it had.
  } else if (tracks === null) {
    noPage.push(artist.name);
    node.delete("years");
  } else {
    const years = doc.createNode(tracks.flatMap((t) => t.year ?? []));
    // `years: [1984, 1986]` on one line, like genres.
    years.flow = true;
    node.set("years", years);
    const list = tracks.map((t) => `${t.title} (${t.year ?? "?"})`).join("; ");
    console.log(`${artist.name}: ${list || "no tracks"}`);
  }
  process.stderr.write(`\r${done + 1}/${todo.length}`);
  if ((done + 1) % SAVE_EVERY === 0) await save();
}
process.stderr.write("\n");
await save();
console.log(`Wrote ${DEFAULT_CATALOG_PATH}.`);
if (failed.length > 0) {
  console.log(
    `The lookup failed for these, so they keep their years. To try again:\n  ${failed.map((id) => `--artist ${id}`).join(" ")}`,
  );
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
