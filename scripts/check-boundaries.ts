// Fails when an import crosses one of the boundaries in boundaries.ts.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { findViolations } from "./boundaries.ts";

const paths = execFileSync("git", ["ls-files", "--", "apps", "packages"], { encoding: "utf8" })
  .split("\n")
  .filter((path) => /\.(ts|svelte)$/.test(path));
const violations = findViolations(
  paths.map((path) => ({ path, source: readFileSync(path, "utf8") })),
);

if (violations.length > 0) {
  console.error(violations.join("\n"));
  console.error(`\n${violations.length} import(s) cross a boundary. See scripts/boundaries.ts.`);
  process.exit(1);
}
console.log(`No boundary crossed in ${paths.length} files.`);
