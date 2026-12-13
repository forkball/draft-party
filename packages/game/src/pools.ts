/**
 * Whether something is in a room's pool: for every facet it's filtered by, like its genres or
 * its decades, it has one of the values the room picked, or the room picked none, which allows
 * any. Facets combine, so 1980s and rock is 80s rock.
 */
export function inPool<F extends { [K in keyof F]: readonly unknown[] }>(
  facets: F,
  filter: { readonly [K in keyof F]: readonly F[K][number][] },
): boolean {
  return (Object.keys(facets) as (keyof F)[]).every((facet) => {
    const picked: readonly unknown[] = filter[facet];
    return picked.length === 0 || facets[facet].some((value) => picked.includes(value));
  });
}

/**
 * The items a room drafts from: those `inPool` with its filter, by the facets `facetsOf` gives.
 * Tiers are split within this pool, so a jazz room's headliners are the biggest jazz acts, not
 * whichever jazz acts make the whole catalog's top fifth.
 */
export function poolFor<A, F extends { [K in keyof F]: readonly unknown[] }>(
  items: readonly A[],
  filter: { readonly [K in keyof F]: readonly F[K][number][] },
  facetsOf: (item: A) => F,
): A[] {
  return items.filter((item) => inPool(facetsOf(item), filter));
}
