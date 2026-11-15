// Adds shadcn-svelte components, then fits them to this repo: the CLI writes
// imports like `#lib/utils.js`, but `#lib/*` imports here name the real file.
// Usage: pnpm --filter web ui:add dialog popover
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const names = process.argv.slice(2);
if (names.length === 0) {
  console.error("Name the components to add, like: pnpm --filter web ui:add dialog");
  process.exit(1);
}

const UI = "src/lib/components/ui";
execFileSync("pnpm", ["exec", "shadcn-svelte", "add", ...names], { stdio: "inherit" });

for (const entry of readdirSync(UI, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  const source = readFileSync(path, "utf8");
  const fixed = source.replaceAll(/(["'])#lib\/([\w/-]+)\.js\1/g, "$1#lib/$2.ts$1");
  if (fixed !== source) writeFileSync(path, fixed);
}

execFileSync("pnpm", ["exec", "prettier", "--write", UI, "package.json"], { stdio: "inherit" });
