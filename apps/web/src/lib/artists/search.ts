// Accents and case don't matter when searching: "bjork" finds Björk.
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether `name` contains `query`, ignoring case, accents and the query's outer spaces. */
export function nameMatches(name: string, query: string): boolean {
  const folded = fold(query.trim());
  return !folded || fold(name).includes(folded);
}
