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
import { parseArgs } from "node:util";
import { visit } from "yaml";
import { decadeOf, decadesOf } from "@draft/festival";
import { backfillFetches, openCatalogFile, retrying } from "../src/backfill.ts";
import {
  backfillTargets,
  topTrackYears,
  type MusicBrainzArtist,
  type TopTrackYears,
} from "../src/years.ts";
import { DEFAULT_CATALOG_PATH } from "../src/yaml-source.ts";

/**
 * The run's arguments, then the id of each artist it has looked up, so running the same
 * command again skips them. Removed once every artist is done.
 */
const PROGRESS_PATH = new URL("../.backfill-years-progress", import.meta.url);

const { musicbrainz, deezer } = backfillFetches();
const lookUp = (deezerId: number, artist: MusicBrainzArtist | undefined) =>
  retrying(() => topTrackYears(deezerId, { fetchFn: deezer, musicbrainz, artist }));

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

// Only the years lines change.
const { doc, artists, entry, save } = await openCatalogFile(DEFAULT_CATALOG_PATH);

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
  await save();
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
const { artists: all } = await openCatalogFile(DEFAULT_CATALOG_PATH);
const anyTrack = new Map<number, number>();
const mostTracks = new Map<number, number>();
for (const { years = [] } of all) {
  for (const decade of decadesOf(years)) anyTrack.set(decade, (anyTrack.get(decade) ?? 0) + 1);
  // The decade most of their top tracks are from, the earlier one on a tie.
  const counts = years.map(decadeOf);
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
