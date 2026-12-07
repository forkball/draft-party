import { slugify } from "./slug.ts";

/** Fixes to the names Last.fm gives, and the names the import leaves out. */

/**
 * Names the import never takes, though the group listens to them: things that aren't a
 * performer a lineup could book, such as a cartoon's soundtrack, and artists players can't
 * hear, whose Deezer page has no tracks. Matched by slug.
 */
export const EXCLUDED_NAMES: readonly string[] = [
  "Over The Garden Wall",
  // Colin Vearncombe ("Wonderful Life"): his Deezer page has no tracks, so no sample or years.
  "Black",
];
const EXCLUDED_SLUGS: ReadonlySet<string> = new Set(EXCLUDED_NAMES.map(slugify));

/** Whether the import leaves this name out (see `EXCLUDED_NAMES`). */
export function isExcluded(name: string): boolean {
  return EXCLUDED_SLUGS.has(slugify(name));
}

/**
 * Spellings Last.fm keeps as a separate artist, and the name to show instead. Only needed
 * when the odd spelling is the one that tops the chart: otherwise merging keeps the other.
 */
const NAME_FIXES: Record<string, string> = {
  "JAŸ-Z": "JAY-Z",
};

/** The name to show for a Last.fm spelling: corrected, or as it is. */
export function fixName(name: string): string {
  return NAME_FIXES[name] ?? name;
}

/** Corrected names, whose listener count the import looks up, because the chart has another spelling's. */
export const FIXED_NAMES: ReadonlySet<string> = new Set(Object.values(NAME_FIXES));
