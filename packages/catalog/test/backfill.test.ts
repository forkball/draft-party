import { copyFile, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { openCatalogFile, retrying } from "../src/backfill.ts";
import { LookupError } from "../src/deezer.ts";

const fixture = new URL("fixtures/valid.yml", import.meta.url);

test("retries a lookup that's worth retrying, waiting longer each time", async () => {
  const waits: number[] = [];
  let calls = 0;
  const result = await retrying(
    async () => {
      if (++calls < 3) throw new LookupError("rate limited", true, 429);
      return "found";
    },
    { wait: async (ms) => void waits.push(ms) },
  );
  expect(result).toBe("found");
  expect(waits).toEqual([2000, 4000]);
});

test("gives up on a refusal, and after the last attempt", async () => {
  const wait = async () => {};
  const refused = new LookupError("not found", false, 404);
  await expect(retrying(() => Promise.reject(refused), { wait })).rejects.toBe(refused);
  let calls = 0;
  const busy = new LookupError("busy", true, 503);
  await expect(
    retrying(
      () => {
        calls++;
        return Promise.reject(busy);
      },
      { attempts: 3, wait },
    ),
  ).rejects.toBe(busy);
  expect(calls).toBe(3);
});

test("edits the catalog file in place, keeping its comments", async () => {
  const path = join(await mkdtemp(join(tmpdir(), "catalog-")), "artists.yml");
  await copyFile(fixture, path);
  const file = await openCatalogFile(path);
  expect(file.artists[0]?.id).toBe("fixture-headliner");
  file.entry(0).set("deezer", 399);
  await file.save();
  const saved = await readFile(path, "utf8");
  expect(saved).toContain("deezer: 399");
  expect(saved).toContain("# No genres: the field is optional.");
  expect(() => file.entry(99)).toThrow("entry 100 isn't an artist");
});
