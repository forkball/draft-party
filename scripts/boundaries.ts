import { dirname, join, normalize } from "node:path";

// Which code may import which. ESLint already keeps Fastify in the server's `http/` and Node
// out of the browser packages; these are the rules it can't express.

/** The workspace packages each package may import. `@draft/catalog` is Node tooling. */
const PACKAGE_DEPS: Record<string, readonly string[]> = {
  api: ["@draft/festival", "@draft/game"],
  festival: [],
  game: [],
  catalog: ["@draft/festival", "@draft/game"],
};

/** The server folders that hold the rules and the data, each on its own. */
const SERVER_DOMAINS = [
  "accounts",
  "artists",
  "auth",
  "history",
  "live",
  "results",
  "rooms",
  "voting",
];

/** What any server domain may import besides itself. */
const SERVER_SHARED = ["shared", "db"];

/** Imports across server domains that are allowed, by file, with why. */
const SERVER_EXCEPTIONS: Record<string, readonly string[]> = {
  // The room server's registry keeps one live room per room the room service holds, so it
  // drives that service.
  "apps/server/src/live/registry.ts": ["rooms"],
};

export interface SourceFile {
  /** From the repository's root, with forward slashes. */
  path: string;
  source: string;
}

/** The module specifiers a file imports or re-exports, static or dynamic. */
export function importsOf(source: string): string[] {
  const pattern =
    /(?:^|[\s;])(?:import|export)\b[^"'`;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*(?:\(\s*)?["']([^"']+)["']/g;
  return Array.from(source.matchAll(pattern), (match) => (match[1] ?? match[2])!);
}

/** Where a relative import points, from the repository's root, or null for a package. */
function target(from: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  return normalize(join(dirname(from), specifier))
    .split("\\")
    .join("/");
}

const isTest = (path: string) => /\.test\.ts$/.test(path) || path.includes("/test/");

/** Why this import crosses a boundary, or null when it doesn't. */
function violation(from: string, specifier: string): string | null {
  const to = target(from, specifier);
  const pkg = /^packages\/([^/]+)\//.exec(from)?.[1];
  if (pkg) {
    if (to && !to.startsWith(`packages/${pkg}/`)) return `reaches outside packages/${pkg}`;
    const allowed = PACKAGE_DEPS[pkg] ?? [];
    if (
      specifier.startsWith("@draft/") &&
      !allowed.includes(specifier.split("/").slice(0, 2).join("/"))
    )
      return `@draft/${pkg} may import only ${allowed.join(", ") || "no workspace package"}`;
    return null;
  }
  if (from.startsWith("apps/web/")) {
    if (specifier.startsWith("@draft/catalog"))
      return "the web app doesn't bundle the catalog's tooling";
    if (to?.startsWith("apps/server/"))
      return "the web app talks to the server over HTTP and the socket";
    return null;
  }
  const domain = /^apps\/server\/src\/([^/]+)\//.exec(from)?.[1];
  if (domain && SERVER_DOMAINS.includes(domain) && to && !isTest(from)) {
    const into = /^apps\/server\/src\/([^/]+)\//.exec(to)?.[1];
    if (!into || into === domain || SERVER_SHARED.includes(into)) return null;
    if (SERVER_EXCEPTIONS[from]?.includes(into)) return null;
    return `the ${domain} domain imports ${into}/: move what both need into shared/ or db/`;
  }
  return null;
}

/** Every import in these files that crosses a boundary. */
export function findViolations(files: readonly SourceFile[]): string[] {
  return files.flatMap(({ path, source }) =>
    importsOf(source).flatMap((specifier) => {
      const reason = violation(path, specifier);
      return reason ? [`${path}: "${specifier}": ${reason}`] : [];
    }),
  );
}
