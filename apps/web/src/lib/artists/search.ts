import { TIERS } from "@draft/game";
// Accents and case don't matter when searching: "bjork" finds Björk.
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether `name` contains `query`, ignoring case, accents and the query's outer spaces. */
export function nameMatches(name: string, query: string): boolean {
  const folded = fold(query.trim());
  return !folded || fold(name).includes(folded);
}

/** `artists` grouped by tier, headliners first, leaving out tiers with none of them. */
export function groupByTier<A extends { tier: number }>(
  artists: readonly A[],
): { tier: number; artists: A[] }[] {
  return TIERS.map((tier) => ({
    tier,
    artists: artists.filter((artist) => artist.tier === tier),
  })).filter((group) => group.artists.length > 0);
}
